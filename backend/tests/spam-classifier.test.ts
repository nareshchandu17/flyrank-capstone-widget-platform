import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "@/app";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { setAiClientForTesting, type AiClientLike } from "@/lib/ai";
import { evaluateSpamHeuristics } from "@/modules/ai/spamHeuristics";
import { waitForPendingSpamChecks } from "@/modules/ai/spamClassifier";
import { registerTenantWithWidget } from "./helpers";

vi.mock("@/modules/enrichment/enrich", () => ({
  enrichIp: vi.fn().mockResolvedValue({ country: null, city: null }),
}));

const app = createApp();

let ipCounter = 50;
function nextIp() {
  ipCounter += 1;
  return `10.99.0.${ipCounter}`;
}

function makeMockClient(generateContent: AiClientLike["models"]["generateContent"]): AiClientLike {
  return { models: { generateContent } };
}

afterEach(async () => {
  await waitForPendingSpamChecks();
  setAiClientForTesting(undefined);
});

describe("Spam heuristics (Stage 1 deterministic pre-filter)", () => {
  it("short-circuits obvious keyboard gibberish at 0 LLM cost", () => {
    const res = evaluateSpamHeuristics({
      email: "bot@example.com",
      message: "asdfasdfasdf qwerqwerqwer bcdfghjklmnpq",
    });
    expect(res.shouldShortCircuit).toBe(true);
    expect(res.category).toBe("gibberish");
    expect(res.score).toBeGreaterThanOrEqual(0.9);
  });

  it("short-circuits multi-link crypto promotional spam", () => {
    const res = evaluateSpamHeuristics({
      email: "promo@mailinator.com",
      message: "Buy crypto now! Guaranteed ROI https://a.co https://b.co https://c.co",
    });
    expect(res.shouldShortCircuit).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(0.9);
  });

  it("does NOT false-flag legitimate B2B leads or short names", () => {
    const res = evaluateSpamHeuristics({
      name: "Naresh",
      email: "naresh@acme.io",
      message: "Interested in enterprise SSO pricing for 40 seats.",
    });
    expect(res.shouldShortCircuit).toBe(false);
    expect(res.score).toBe(0);
  });
});

describe("Semantic spam classification pipeline (End-to-End)", () => {
  it("flags obvious heuristic spam without calling Gemini or spending AI quota", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, widget, tenantId } = await registerTenantWithWidget(app, "spam-heuristic");
    await request(app)
      .patch(`/api/widgets/${widget.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        fields: [
          { name: "email", label: "Email", type: "email", required: true },
          { name: "message", label: "Message", type: "textarea", required: false },
        ],
      });

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: {
          email: "spam@example.com",
          message: "asdfasdfasdf qwerqwerqwer zxcvzxcvzxcv",
        },
      });

    expect(res.status).toBe(201);
    await waitForPendingSpamChecks();

    expect(generateContent).not.toHaveBeenCalled();

    const stored = await prisma.submission.findFirst({ where: { widgetId: widget.id } });
    expect(stored?.aiFlaggedSpam).toBe(true);
    expect(stored?.aiSpamCategory).toBe("gibberish");
    expect(stored?.aiSpamCheckedAt).not.toBeNull();

    const logs = await prisma.aiUsageLog.count({
      where: { tenantId, feature: "spam_check" },
    });
    expect(logs).toBe(0);
  });

  it("classifies a clean lead via Gemini and logs tokens to ai_usage_logs", async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        spamScore: 0.06,
        isSpam: false,
        category: "clean",
        reason: "Genuine enterprise demo request with work email.",
      }),
      usageMetadata: { promptTokenCount: 110, candidatesTokenCount: 28 },
    });
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, widget, tenantId } = await registerTenantWithWidget(app, "spam-clean");
    await request(app)
      .patch(`/api/widgets/${widget.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        fields: [
          { name: "email", label: "Email", type: "email", required: true },
          { name: "message", label: "Message", type: "textarea", required: false },
        ],
      });

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: {
          email: "vp@enterprise.com",
          message: "Can we schedule a technical walkthrough next Tuesday?",
        },
      });

    expect(res.status).toBe(201);
    await waitForPendingSpamChecks();

    // Clean lead chains into Stage 3 lead_intent after spam_check (2 calls total)
    expect(generateContent).toHaveBeenCalledTimes(2);

    const stored = await prisma.submission.findFirst({ where: { widgetId: widget.id } });
    expect(stored?.aiFlaggedSpam).toBe(false);
    expect(stored?.aiSpamScore).toBe(0.06);
    expect(stored?.aiSpamCategory).toBe("clean");
    expect(stored?.aiSpamCheckedAt).not.toBeNull();

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId, feature: "spam_check" },
      orderBy: { createdAt: "desc" },
    });
    expect(log?.status).toBe("success");
    expect(log?.promptTokens).toBe(110);
    expect(log?.outputTokens).toBe(28);
  });

  it("separates clean vs spam in GET /api/dashboard/submissions with live counts", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          spamScore: 0.91,
          isSpam: true,
          category: "promotional",
          reason: "Unsolicited cold outreach selling backlinks.",
        }),
        usageMetadata: { promptTokenCount: 95, candidatesTokenCount: 24 },
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          spamScore: 0.04,
          isSpam: false,
          category: "clean",
          reason: "Legitimate waitlist signup.",
        }),
        usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20 },
      });
    setAiClientForTesting(makeMockClient(generateContent));

    const { token, widget } = await registerTenantWithWidget(app, "spam-filter");
    await request(app)
      .patch(`/api/widgets/${widget.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        fields: [
          { name: "email", label: "Email", type: "email", required: true },
          { name: "message", label: "Message", type: "textarea", required: false },
        ],
      });

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "growth@agency.biz", message: "We can boost your domain authority fast." },
      });

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "founder@startup.dev", message: "Add me to the early access cohort." },
      });

    await waitForPendingSpamChecks();

    const spamRes = await request(app)
      .get("/api/dashboard/submissions?spam=spam")
      .set("Authorization", `Bearer ${token}`);
    expect(spamRes.status).toBe(200);
    expect(spamRes.body.items).toHaveLength(1);
    expect(spamRes.body.items[0].aiFlaggedSpam).toBe(true);
    expect(spamRes.body.counts).toEqual({ all: 2, clean: 1, spam: 1 });

    const cleanRes = await request(app)
      .get("/api/dashboard/submissions?spam=clean")
      .set("Authorization", `Bearer ${token}`);
    expect(cleanRes.status).toBe(200);
    expect(cleanRes.body.items).toHaveLength(1);
    expect(cleanRes.body.items[0].aiFlaggedSpam).toBe(false);
  });

  it("fails open without dropping the lead when Gemini returns malformed JSON", async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: "NOT_VALID_JSON{{{" });
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId } = await registerTenantWithWidget(app, "spam-failopen");

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "real@customer.com" },
      });

    expect(res.status).toBe(201);
    await waitForPendingSpamChecks();

    const stored = await prisma.submission.findFirst({ where: { widgetId: widget.id } });
    expect(stored).not.toBeNull();
    expect(stored?.aiFlaggedSpam).toBe(false);
    expect(stored?.aiSpamCheckedAt).toBeNull();

    const log = await prisma.aiUsageLog.findFirst({
      where: { tenantId, feature: "spam_check" },
    });
    expect(log?.status).toBe("failed");
  });

  it("respects daily tenant budget without calling Gemini and logs budget_exceeded", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId } = await registerTenantWithWidget(app, "spam-budget");

    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_TENANT_LIMIT }, () => ({
        tenantId,
        feature: "spam_check",
        model: env.GEMINI_MODEL,
        latencyMs: 50,
        status: "success",
      })),
    });

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "buyer@company.com" },
      });

    expect(res.status).toBe(201);
    await waitForPendingSpamChecks();

    expect(generateContent).not.toHaveBeenCalled();

    const budgetLog = await prisma.aiUsageLog.findFirst({
      where: { tenantId, status: "budget_exceeded" },
    });
    expect(budgetLog).not.toBeNull();
  });

  it("never invokes AI when a submission is silently dropped by the honeypot", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget } = await registerTenantWithWidget(app, "spam-honeypot");

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        website: "http://bot-filled-honeypot.example",
        data: { email: "bot@spam.net" },
      });

    await waitForPendingSpamChecks();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("supports manual override + on-demand recheck and enforces tenant isolation", async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        spamScore: 0.88,
        isSpam: true,
        category: "promotional",
        reason: "Promo pitch detected.",
      }),
      usageMetadata: { promptTokenCount: 70, candidatesTokenCount: 18 },
    });
    setAiClientForTesting(makeMockClient(generateContent));

    const tenantA = await registerTenantWithWidget(app, "spam-iso-a");
    const tenantB = await registerTenantWithWidget(app, "spam-iso-b");

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: tenantA.widget.id,
        data: { email: "lead@company.com" },
      });
    await waitForPendingSpamChecks();

    const sub = await prisma.submission.findFirstOrThrow({
      where: { widgetId: tenantA.widget.id },
    });
    expect(sub.aiFlaggedSpam).toBe(true);

    // Tenant B must NOT be able to override Tenant A's submission
    const forbidden = await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/spam`)
      .set("Authorization", `Bearer ${tenantB.token}`)
      .send({ isSpam: false });
    expect(forbidden.status).toBe(404);

    // Tenant A marks false positive as Not Spam
    const overrideRes = await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/spam`)
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({ isSpam: false });
    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.submission.aiFlaggedSpam).toBe(false);
    expect(overrideRes.body.submission.aiSpamCategory).toBe("manual");

    // Tenant A runs on-demand AI recheck
    const recheckRes = await request(app)
      .post(`/api/dashboard/submissions/${sub.id}/recheck-spam`)
      .set("Authorization", `Bearer ${tenantA.token}`);
    expect(recheckRes.status).toBe(200);
    expect(recheckRes.body.submission.aiFlaggedSpam).toBe(true);
    expect(recheckRes.body.submission.aiSpamScore).toBe(0.88);
  });
});
