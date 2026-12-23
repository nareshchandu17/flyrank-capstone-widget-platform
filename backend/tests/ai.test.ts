import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "@/app";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import {
  generateStructuredAi,
  getActiveAiModel,
  getUtcDayStart,
  setAiClientForTesting,
  type AiClientLike,
} from "@/lib/ai";
import { createWidgetSchema } from "@/modules/widgets/schema";
import { generatedWidgetConfigSchema } from "@/modules/ai/schemas";
import { registerTenant } from "./helpers";

const app = createApp();
const testToken = jwt.sign({ tenantId: "test-tenant" }, env.JWT_SECRET, { expiresIn: "1h" });

function makeMockClient(response: {
  text: string;
  promptTokenCount?: number;
  candidatesTokenCount?: number;
}) {
  const generateContent = vi.fn().mockResolvedValue({
    text: response.text,
    usageMetadata: {
      promptTokenCount: response.promptTokenCount ?? 120,
      candidatesTokenCount: response.candidatesTokenCount ?? 85,
    },
  });
  const client: AiClientLike = { models: { generateContent } };
  return { client, generateContent };
}

afterEach(() => {
  setAiClientForTesting(undefined);
});

describe("AI Prompt-to-Widget endpoint", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app)
      .post("/api/ai/generate-widget")
      .send({ prompt: "Dark mode waitlist widget" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects prompts shorter than 5 characters with 400 when authenticated", async () => {
    const res = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${testToken}`)
      .send({ prompt: "hi" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("fails open with 503 when AI is disabled in test mode", async () => {
    const res = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${testToken}`)
      .send({ prompt: "A dark mode SaaS waitlist widget" });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AI_DISABLED");
  });

  it("returns 401 for unauthenticated GET /api/ai/usage", async () => {
    const res = await request(app).get("/api/ai/usage");
    expect(res.status).toBe(401);
  });

  it("reports accurate daily UTC usage with strict tenant isolation", async () => {
    const tenantA = await registerTenant(app, "ai-usage-a");
    const tenantB = await registerTenant(app, "ai-usage-b");
    const model = getActiveAiModel();

    const yesterdayUtc = new Date(getUtcDayStart().getTime() - 60_000);

    await prisma.aiUsageLog.createMany({
      data: [
        {
          tenantId: tenantA.tenantId,
          feature: "prompt_to_widget",
          model,
          promptTokens: 50,
          outputTokens: 40,
          latencyMs: 210,
          status: "success",
        },
        {
          tenantId: tenantA.tenantId,
          feature: "prompt_to_widget",
          model,
          promptTokens: 50,
          outputTokens: 40,
          latencyMs: 180,
          status: "success",
        },
        {
          // Prior UTC day should NOT count toward today's quota
          tenantId: tenantA.tenantId,
          feature: "prompt_to_widget",
          model,
          promptTokens: 50,
          outputTokens: 40,
          latencyMs: 180,
          status: "success",
          createdAt: yesterdayUtc,
        },
        {
          // Failed logs should not consume daily quota
          tenantId: tenantA.tenantId,
          feature: "prompt_to_widget",
          model,
          latencyMs: 90,
          status: "failed",
        },
      ],
    });

    const resA = await request(app)
      .get("/api/ai/usage")
      .set("Authorization", `Bearer ${tenantA.token}`);
    expect(resA.status).toBe(200);
    expect(resA.body).toEqual({
      usedToday: 2,
      dailyLimit: env.AI_DAILY_TENANT_LIMIT,
      remaining: env.AI_DAILY_TENANT_LIMIT - 2,
      enabled: false,
    });

    const resB = await request(app)
      .get("/api/ai/usage")
      .set("Authorization", `Bearer ${tenantB.token}`);
    expect(resB.status).toBe(200);
    expect(resB.body.usedToday).toBe(0);
    expect(resB.body.remaining).toBe(env.AI_DAILY_TENANT_LIMIT);
  });

  it("separates systemInstruction, omits temperature, logs usage, and feeds cleanly into POST /api/widgets", async () => {
    const tenant = await registerTenant(app, "ai-success");
    const userPrompt = "Dark mode enterprise demo form with phone and work email";
    const validAiPayload = {
      type: "SIGNUP",
      title: "Request enterprise demo",
      description: "Book a 15-minute architecture walkthrough.",
      buttonText: "Book demo",
      fields: [
        { name: "workEmail", label: "Work email", type: "email", required: true },
        { name: "phone", label: "Phone", type: "phone", required: false },
      ],
      displayOptions: {
        position: "center",
        delaySeconds: 0,
        theme: "dark",
        primaryColor: "#10b981",
        fontFamily: "system",
        borderRadius: 10,
        shadow: "medium",
        animation: "fade",
      },
    };

    const { client, generateContent } = makeMockClient({
      text: JSON.stringify(validAiPayload),
      promptTokenCount: 145,
      candidatesTokenCount: 92,
    });
    setAiClientForTesting(client);

    const genRes = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${tenant.token}`)
      .send({ prompt: userPrompt });

    expect(genRes.status).toBe(200);
    expect(generateContent).toHaveBeenCalledTimes(1);

    const callArg = generateContent.mock.calls[0]?.[0];
    expect(callArg.model).toBe(getActiveAiModel());
    expect(callArg.contents).toBe(userPrompt);
    expect(typeof callArg.config.systemInstruction).toBe("string");
    expect(callArg.config.systemInstruction.length).toBeGreaterThan(20);
    expect("temperature" in callArg.config).toBe(false);
    expect(callArg.config.abortSignal).toBeInstanceOf(AbortSignal);

    const parsedForCreate = createWidgetSchema.parse(genRes.body.config);
    expect(parsedForCreate.displayOptions.theme).toBe("dark");
    expect(parsedForCreate.displayOptions.position).toBe("center");
    expect(parsedForCreate.fields[1]?.type).toBe("phone");

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId: tenant.tenantId, feature: "prompt_to_widget" },
      orderBy: { createdAt: "desc" },
    });
    expect(log).not.toBeNull();
    expect(log?.status).toBe("success");
    expect(log?.model).toBe(getActiveAiModel());
    expect(log?.promptTokens).toBe(145);
    expect(log?.outputTokens).toBe(92);
    expect(log?.latencyMs).toBeGreaterThanOrEqual(0);

    const createRes = await request(app)
      .post("/api/widgets")
      .set("Authorization", `Bearer ${tenant.token}`)
      .send(genRes.body.config);
    expect(createRes.status).toBe(201);
    expect(createRes.body.widget.title).toBe("Request enterprise demo");
    expect(createRes.body.widget.displayOptions.theme).toBe("dark");
  });

  it("returns 502 with standardized error envelope and logs failed status on invalid JSON", async () => {
    const tenant = await registerTenant(app, "ai-invalid-json");
    const { client } = makeMockClient({ text: "not valid json {{" });
    setAiClientForTesting(client);

    const res = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${tenant.token}`)
      .send({ prompt: "Waitlist form with email" });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("AI_GENERATION_FAILED");

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId: tenant.tenantId, status: "failed" },
    });
    expect(log).not.toBeNull();
  });

  it("returns 502 with standardized error envelope and logs failed status on Zod-invalid JSON", async () => {
    const tenant = await registerTenant(app, "ai-invalid-zod");
    const { client } = makeMockClient({
      text: JSON.stringify({ type: "INVALID_TYPE", fields: [] }),
    });
    setAiClientForTesting(client);

    const res = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${tenant.token}`)
      .send({ prompt: "Waitlist form with email" });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("AI_GENERATION_FAILED");
    expect(typeof res.body.error.message).toBe("string");

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId: tenant.tenantId, status: "failed" },
    });
    expect(log).not.toBeNull();
  });

  it("times out stalled upstream calls and logs failed status", async () => {
    const tenant = await registerTenant(app, "ai-timeout");
    const slowClient: AiClientLike = {
      models: {
        generateContent: () => new Promise(() => {}),
      },
    };
    setAiClientForTesting(slowClient);

    const result = await generateStructuredAi({
      tenantId: tenant.tenantId,
      feature: "prompt_to_widget",
      systemInstruction: "Return JSON.",
      prompt: "Dark mode waitlist",
      schema: generatedWidgetConfigSchema,
      timeoutMs: 30,
    });

    expect(result.data).toBeNull();
    expect(result.reason).toBe("error");

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId: tenant.tenantId, status: "failed" },
    });
    expect(log).not.toBeNull();
  });

  it("enforces daily per-tenant quota with 429, logs budget_exceeded, and skips Gemini", async () => {
    const tenant = await registerTenant(app, "ai-quota");
    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_TENANT_LIMIT }, () => ({
        tenantId: tenant.tenantId,
        feature: "prompt_to_widget",
        model: getActiveAiModel(),
        promptTokens: 10,
        outputTokens: 10,
        latencyMs: 50,
        status: "success",
      })),
    });

    const { client, generateContent } = makeMockClient({
      text: JSON.stringify({}),
    });
    setAiClientForTesting(client);

    const res = await request(app)
      .post("/api/ai/generate-widget")
      .set("Authorization", `Bearer ${tenant.token}`)
      .send({ prompt: "Simple newsletter signup form" });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("AI_QUOTA_EXCEEDED");
    expect(generateContent).not.toHaveBeenCalled();

    const exceededLog = await prisma.aiUsageLog.findFirst({
      where: { tenantId: tenant.tenantId, status: "budget_exceeded" },
    });
    expect(exceededLog).not.toBeNull();
  });

  it("enforces the daily quota atomically under concurrent DB-fallback requests", async () => {
    const tenant = await registerTenant(app, "ai-concurrent-quota");
    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_TENANT_LIMIT - 1 }, () => ({
        tenantId: tenant.tenantId,
        feature: "prompt_to_widget",
        model: getActiveAiModel(),
        promptTokens: 5,
        outputTokens: 5,
        latencyMs: 10,
        status: "success",
      })),
    });

    const generateContent = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 40));
      return {
        text: JSON.stringify({
          type: "SIGNUP",
          title: "Race test widget",
          description: "Testing atomic reservation.",
          buttonText: "Submit",
          fields: [{ name: "email", label: "Email", type: "email", required: true }],
          displayOptions: {
            position: "bottom-right",
            delaySeconds: 0,
            theme: "dark",
            primaryColor: "#10b981",
            fontFamily: "system",
            borderRadius: 10,
            shadow: "medium",
            animation: "fade",
          },
        }),
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 15 },
      };
    });
    setAiClientForTesting({ models: { generateContent } });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        generateStructuredAi({
          tenantId: tenant.tenantId,
          feature: "prompt_to_widget",
          systemInstruction: "Return JSON.",
          prompt: "Simple email signup",
          schema: generatedWidgetConfigSchema,
        }),
      ),
    );

    const allowed = results.filter((r) => r.data !== null);
    const exceeded = results.filter((r) => r.reason === "budget_exceeded");
    expect(allowed).toHaveLength(1);
    expect(exceeded).toHaveLength(4);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});
