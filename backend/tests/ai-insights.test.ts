import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "@/app";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { setAiClientForTesting, type AiClientLike } from "@/lib/ai";
import { registerTenantWithWidget } from "./helpers";

const app = createApp();

function makeMockClient(generateContent: AiClientLike["models"]["generateContent"]): AiClientLike {
  return { models: { generateContent } };
}

function mockInsightsResponse() {
  return {
    text: JSON.stringify({
      healthStatus: "attention",
      executiveSummary:
        "Your widgets captured 2 clean leads from 4 impressions (50.0% CVR), while 1 submission was blocked as promotional spam.",
      spamHealthNote:
        "Spam rate is 33.3%; heuristic and semantic checks cleanly separated promotional noise from high-intent enterprise leads.",
      keyFindings: [
        {
          title: "Strong High-Intent Lead Share",
          detail: "Half of clean leads were scored HIGH intent over the last 30 days.",
          metric: "50% High Intent",
          trend: "up",
        },
        {
          title: "Elevated Promotional Spam",
          detail: "One of three submissions was flagged as promotional spam.",
          metric: "33.3% Spam",
          trend: "down",
        },
      ],
      recommendations: [
        {
          priority: "high",
          action: "Prioritize sub-2-hour follow-up on HIGH-intent enterprise inquiries.",
          expectedImpact: "Improves demo booking rate from qualified pipeline.",
          targetWidgetTitle: null,
        },
        {
          priority: "medium",
          action: "Clarify B2B qualification copy on the signup headline.",
          expectedImpact: "Reduces low-fit and promotional form submissions.",
          targetWidgetTitle: null,
        },
      ],
    }),
    usageMetadata: { promptTokenCount: 240, candidatesTokenCount: 155 },
  };
}

afterEach(() => {
  setAiClientForTesting(undefined);
});

describe("AI Insights Brief endpoints (End-to-End)", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const getRes = await request(app).get("/api/ai/insights/latest");
    expect(getRes.status).toBe(401);

    const postRes = await request(app).post("/api/ai/insights").send({ rangeDays: 30 });
    expect(postRes.status).toBe(401);
  });

  it("validates rangeDays and rejects unsupported values with 400", async () => {
    const { token } = await registerTenantWithWidget(app, "insights-val");

    const res = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${token}`)
      .send({ rangeDays: 14 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns deterministic empty-state brief without calling Gemini when workspace has no activity", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, tenantId } = await registerTenantWithWidget(app, "insights-empty");

    const res = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${token}`)
      .send({ rangeDays: 30 });

    expect(res.status).toBe(200);
    expect(res.body.insight.source).toBe("empty_state");
    expect(res.body.insight.brief.keyFindings.length).toBeGreaterThanOrEqual(2);
    expect(generateContent).not.toHaveBeenCalled();

    const logs = await prisma.aiUsageLog.count({
      where: { tenantId, feature: "insights" },
    });
    expect(logs).toBe(0);
  });

  it("aggregates metrics accurately, strips all raw PII from prompt, caches in DB, and detects staleness", async () => {
    const generateContent = vi.fn().mockResolvedValue(mockInsightsResponse());
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, tenantId, widget } = await registerTenantWithWidget(app, "insights-full");

    await prisma.impression.createMany({
      data: Array.from({ length: 4 }, () => ({
        tenantId,
        widgetId: widget.id,
        device: "DESKTOP" as const,
      })),
    });

    await prisma.submission.createMany({
      data: [
        {
          tenantId,
          widgetId: widget.id,
          ip: "10.0.0.1",
          data: { email: "secret-ceo-pii@acme.io", message: "Confidential merger inquiry" },
          country: "IN",
          aiFlaggedSpam: false,
          aiIntent: "HIGH",
        },
        {
          tenantId,
          widgetId: widget.id,
          ip: "10.0.0.2",
          data: { email: "casual-user@gmail.com", message: "Just browsing" },
          country: "US",
          aiFlaggedSpam: false,
          aiIntent: "LOW",
        },
        {
          tenantId,
          widgetId: widget.id,
          ip: "10.0.0.3",
          data: { email: "spam@promo.biz", message: "Buy backlinks now" },
          country: "US",
          aiFlaggedSpam: true,
          aiSpamCategory: "promotional",
        },
      ],
    });

    const genRes = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${token}`)
      .send({ rangeDays: 30 });

    expect(genRes.status).toBe(200);
    expect(genRes.body.insight.source).toBe("ai");
    expect(genRes.body.insight.isStale).toBe(false);
    expect(genRes.body.insight.snapshot.totals).toMatchObject({
      impressions: 4,
      totalSubmissions: 3,
      cleanLeads: 2,
      spamSubmissions: 1,
      highIntentLeads: 1,
      lowIntentLeads: 1,
      conversionRatePct: 50,
      spamRatePct: 33.3,
    });

    expect(generateContent).toHaveBeenCalledTimes(1);
    const sentPrompt = generateContent.mock.calls[0]?.[0]?.contents as string;
    expect(sentPrompt).not.toContain("secret-ceo-pii@acme.io");
    expect(sentPrompt).not.toContain("Confidential merger inquiry");

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId, feature: "insights" },
    });
    expect(log?.status).toBe("success");
    expect(log?.promptTokens).toBe(240);
    expect(log?.outputTokens).toBe(155);

    const cachedFresh = await request(app)
      .get("/api/ai/insights/latest?rangeDays=30")
      .set("Authorization", `Bearer ${token}`);
    expect(cachedFresh.status).toBe(200);
    expect(cachedFresh.body.insight.source).toBe("cache");
    expect(cachedFresh.body.insight.isStale).toBe(false);

    await prisma.submission.create({
      data: {
        tenantId,
        widgetId: widget.id,
        ip: "10.0.0.4",
        data: { email: "new@lead.io" },
        aiFlaggedSpam: false,
      },
    });

    const cachedStale = await request(app)
      .get("/api/ai/insights/latest?rangeDays=30")
      .set("Authorization", `Bearer ${token}`);
    expect(cachedStale.status).toBe(200);
    expect(cachedStale.body.insight.isStale).toBe(true);
  });

  it("enforces strict tenant isolation on cached briefs and widget-scoped generation", async () => {
    const generateContent = vi.fn().mockResolvedValue(mockInsightsResponse());
    setAiClientForTesting(makeMockClient(generateContent));

    const tenantA = await registerTenantWithWidget(app, "insights-iso-a");
    const tenantB = await registerTenantWithWidget(app, "insights-iso-b");

    await prisma.impression.create({
      data: { tenantId: tenantA.tenantId, widgetId: tenantA.widget.id, device: "DESKTOP" },
    });

    await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({ rangeDays: 30 });

    const tenantBCache = await request(app)
      .get("/api/ai/insights/latest?rangeDays=30")
      .set("Authorization", `Bearer ${tenantB.token}`);
    expect(tenantBCache.status).toBe(200);
    expect(tenantBCache.body.insight).toBeNull();

    const crossWidget = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${tenantB.token}`)
      .send({ rangeDays: 30, widgetId: tenantA.widget.id });
    expect(crossWidget.status).toBe(404);
    expect(crossWidget.body.error.code).toBe("WIDGET_NOT_FOUND");
  });

  it("returns 502 AI_GENERATION_FAILED and logs failed when Gemini returns malformed JSON", async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: "INVALID_JSON{{" });
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, tenantId, widget } = await registerTenantWithWidget(app, "insights-fail");
    await prisma.impression.create({
      data: { tenantId, widgetId: widget.id, device: "DESKTOP" },
    });

    const res = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${token}`)
      .send({ rangeDays: 30 });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("AI_GENERATION_FAILED");

    const failedLog = await prisma.aiUsageLog.findFirst({
      where: { tenantId, feature: "insights", status: "failed" },
    });
    expect(failedLog).not.toBeNull();
  });

  it("returns 429 AI_QUOTA_EXCEEDED without calling Gemini when daily budget is exhausted", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, tenantId, widget } = await registerTenantWithWidget(app, "insights-quota");
    await prisma.impression.create({
      data: { tenantId, widgetId: widget.id, device: "DESKTOP" },
    });

    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_TENANT_LIMIT }, () => ({
        tenantId,
        feature: "insights",
        model: env.GEMINI_MODEL,
        latencyMs: 35,
        status: "success",
      })),
    });

    const res = await request(app)
      .post("/api/ai/insights")
      .set("Authorization", `Bearer ${token}`)
      .send({ rangeDays: 30 });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("AI_QUOTA_EXCEEDED");
    expect(generateContent).not.toHaveBeenCalled();
  });
});
