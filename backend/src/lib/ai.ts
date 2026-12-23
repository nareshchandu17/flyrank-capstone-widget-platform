import { GoogleGenAI } from "@google/genai";
import { Redis } from "@upstash/redis";
import { z, ZodError } from "zod";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export type AiFeature =
  | "prompt_to_widget"
  | "spam_check"
  | "lead_intent"
  | "insights";

export type AiFailureCategory =
  | "timeout"
  | "invalid_json"
  | "zod_failed"
  | "upstream_4xx_5xx";

/** Minimal structural interface used by the gateway so tests can inject a stub cleanly. */
export interface AiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: string;
      config: {
        responseMimeType: string;
        systemInstruction?: string;
        abortSignal?: AbortSignal;
      };
    }) => Promise<{
      text?: string;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    }>;
  };
}

let testClientOverride: AiClientLike | null | undefined;
let cachedRedis: Redis | null | undefined;

/** Inject a mock AI client in tests (pass `null` to force disabled, `undefined` to reset). */
export function setAiClientForTesting(client: AiClientLike | null | undefined) {
  testClientOverride = client;
}

export function getActiveAiModel(): string {
  return env.GEMINI_MODEL;
}

export function getUtcDayStart(now = new Date()): Date {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

function getSecondsUntilNextUtcMidnight(now = new Date()): number {
  const next = getUtcDayStart(now);
  next.setUTCDate(next.getUTCDate() + 1);
  return Math.max(60, Math.ceil((next.getTime() - now.getTime()) / 1000));
}

function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function getRedisClient(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || env.NODE_ENV === "test") {
    cachedRedis = null;
    return null;
  }
  cachedRedis = new Redis({ url, token });
  return cachedRedis;
}

export function isAiEnabled(): boolean {
  if (testClientOverride !== undefined) {
    return testClientOverride !== null;
  }
  return Boolean(env.GEMINI_API_KEY) && env.NODE_ENV !== "test";
}

function getClient(): AiClientLike | null {
  if (testClientOverride !== undefined) {
    return testClientOverride;
  }
  if (!env.GEMINI_API_KEY || env.NODE_ENV === "test") {
    return null;
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

const PENDING_RESERVATION_TTL_MS = 2 * 60_000;

interface QuotaReservation {
  allowed: boolean;
  redisKey?: string;
  usageLogId?: string;
}

/**
 * Concurrency-safe daily cap: atomically increments an Upstash Redis counter
 * with TTL until next UTC midnight when Redis is available. When falling back
 * to PostgreSQL, acquires a transaction-scoped advisory lock per (tenant, day)
 * and reserves a `pending` row so concurrent requests cannot race past the cap.
 */
async function reserveDailyQuota(
  tenantId: string,
  feature: AiFeature,
  model: string,
): Promise<QuotaReservation> {
  const utcDateKey = getUtcDateKey();
  const redis = getRedisClient();
  if (redis) {
    const key = `widget_platform:ai_daily:${tenantId}:${utcDateKey}`;
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, getSecondsUntilNextUtcMidnight());
      }
      if (count > env.AI_DAILY_TENANT_LIMIT) {
        return { allowed: false, redisKey: key };
      }
      return { allowed: true, redisKey: key };
    } catch (err) {
      logger.warn("Redis daily AI quota check failed; falling back to atomic DB reservation", {
        tenantId,
        error: (err as Error)?.message,
      });
    }
  }

  const now = new Date();
  const startOfUtcDay = getUtcDayStart(now);
  const pendingCutoff = new Date(
    Math.max(startOfUtcDay.getTime(), now.getTime() - PENDING_RESERVATION_TTL_MS),
  );
  const lockKey = `ai_daily:${tenantId}:${utcDateKey}`;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const count = await tx.aiUsageLog.count({
      where: {
        tenantId,
        OR: [
          { status: "success", createdAt: { gte: startOfUtcDay } },
          { status: "pending", createdAt: { gte: pendingCutoff } },
        ],
      },
    });

    if (count >= env.AI_DAILY_TENANT_LIMIT) {
      return { allowed: false };
    }

    const reserved = await tx.aiUsageLog.create({
      data: {
        tenantId,
        feature,
        model,
        promptTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        status: "pending",
      },
      select: { id: true },
    });

    return { allowed: true, usageLogId: reserved.id };
  });
}

async function releaseDailyQuota(redisKey?: string) {
  if (!redisKey) return;
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.decr(redisKey);
  } catch {
    // Non-critical cleanup; ignore transient Redis error.
  }
}

function categorizeFailure(err: unknown): AiFailureCategory {
  if (err instanceof ZodError) return "zod_failed";
  if (err instanceof SyntaxError) return "invalid_json";
  if (err instanceof Error && (err.name === "AbortError" || err.message === "AI_TIMEOUT")) {
    return "timeout";
  }
  return "upstream_4xx_5xx";
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
}

/**
 * Calls Gemini with separate systemInstruction, strict JSON output, hard timeout,
 * Zod validation, and usage metering. Never logs raw prompt text or API keys.
 * Returns `null` on failure or budget limit (fail-open by design).
 */
export async function generateStructuredAi<T>(params: {
  tenantId: string;
  feature: AiFeature;
  systemInstruction: string;
  prompt: string;
  schema: z.ZodType<T>;
  timeoutMs?: number;
}): Promise<{ data: T | null; reason?: "disabled" | "budget_exceeded" | "error" }> {
  const {
    tenantId,
    feature,
    systemInstruction,
    prompt,
    schema,
    timeoutMs = env.AI_TIMEOUT_MS,
  } = params;
  const client = getClient();

  if (!client) {
    return { data: null, reason: "disabled" };
  }

  const model = getActiveAiModel();
  const start = Date.now();
  let reservedRedisKey: string | undefined;
  let reservedUsageLogId: string | undefined;

  try {
    const quota = await reserveDailyQuota(tenantId, feature, model);
    reservedRedisKey = quota.redisKey;
    reservedUsageLogId = quota.usageLogId;

    if (!quota.allowed) {
      await releaseDailyQuota(reservedRedisKey);
      await prisma.aiUsageLog.create({
        data: {
          tenantId,
          feature,
          model,
          latencyMs: Date.now() - start,
          status: "budget_exceeded",
        },
      });
      return { data: null, reason: "budget_exceeded" };
    }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("AI_TIMEOUT"));
      }, timeoutMs);
    });

    let response;
    try {
      response = await Promise.race([
        client.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            systemInstruction,
            abortSignal: controller.signal,
          },
        }),
        timeoutPromise,
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }

    const rawText = stripMarkdownFences(response.text ?? "");
    const parsedJson = JSON.parse(rawText);
    const validated = schema.parse(parsedJson);

    if (reservedUsageLogId) {
      await prisma.aiUsageLog.update({
        where: { id: reservedUsageLogId },
        data: {
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
          latencyMs: Date.now() - start,
          status: "success",
        },
      });
    } else {
      await prisma.aiUsageLog.create({
        data: {
          tenantId,
          feature,
          model,
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
          latencyMs: Date.now() - start,
          status: "success",
        },
      });
    }

    return { data: validated };
  } catch (err) {
    await releaseDailyQuota(reservedRedisKey);
    const category = categorizeFailure(err);

    // Structured failure log — never includes raw user prompt or API key.
    logger.warn("AI generation failed; failing open", {
      feature,
      model,
      tenantId,
      category,
      latencyMs: Date.now() - start,
    });

    if (reservedUsageLogId) {
      await prisma.aiUsageLog
        .update({
          where: { id: reservedUsageLogId },
          data: {
            latencyMs: Date.now() - start,
            status: "failed",
          },
        })
        .catch(() => {});
    } else {
      await prisma.aiUsageLog
        .create({
          data: {
            tenantId,
            feature,
            model,
            latencyMs: Date.now() - start,
            status: "failed",
          },
        })
        .catch(() => {});
    }

    return { data: null, reason: "error" };
  }
}
