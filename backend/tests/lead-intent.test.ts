import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "@/app";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { setAiClientForTesting, type AiClientLike } from "@/lib/ai";
import { waitForPendingSubmissionPipelines } from "@/modules/ai/submissionPipeline";
import { calibrateLeadIntent, extractLeadEmail } from "@/modules/ai/leadIntentSchemas";
import { registerTenantWithWidget } from "./helpers";

vi.mock("@/modules/enrichment/enrich", () => ({
  enrichIp: vi.fn().mockResolvedValue({ country: null, city: null }),
}));

const app = createApp();

let ipCounter = 120;
function nextIp() {
  ipCounter += 1;
  return `10.100.0.${ipCounter}`;
}

function makeMockClient(generateContent: AiClientLike["models"]["generateContent"]): AiClientLike {
  return { models: { generateContent } };
}

function mockCleanSpamResponse() {
  return {
    text: JSON.stringify({
      spamScore: 0.05,
      isSpam: false,
      category: "clean",
      reason: "Genuine B2B inquiry with valid work email.",
    }),
    usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 22 },
  };
}

function mockHighIntentDraftResponse(
  overrides?: Partial<{
    intent: "HIGH" | "MEDIUM" | "LOW";
    intentScore: number;
    draftSubject: string;
    draftReply: string;
  }>,
) {
  return {
    text: JSON.stringify({
      intent: overrides?.intent ?? "HIGH",
      intentScore: overrides?.intentScore ?? 0.91,
      reason: "Enterprise prospect requesting annual pricing for 50 seats.",
      draftSubject: overrides?.draftSubject ?? "Re: Enterprise pricing for 50 seats",
      draftReply:
        overrides?.draftReply ??
        "Hi Alex,\n\nThanks for reaching out about our 50-seat enterprise plan. We would be glad to walk you through SSO and annual billing options.\n\nReply with a couple of times that work for you this week.\n\nBest,\nTest Tenant",
    }),
    usageMetadata: { promptTokenCount: 140, candidatesTokenCount: 65 },
  };
}

async function addMessageField(token: string, widgetId: string) {
  await request(app)
    .patch(`/api/widgets/${widgetId}`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      fields: [
        { name: "name", label: "Name", type: "text", required: false },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "message", label: "Message", type: "textarea", required: false },
      ],
    });
}

afterEach(async () => {
  await waitForPendingSubmissionPipelines();
  setAiClientForTesting(undefined);
});

describe("Lead intent unit helpers", () => {
  it("calibrates intent tiers deterministically from score", () => {
    expect(calibrateLeadIntent(0.95)).toBe("HIGH");
    expect(calibrateLeadIntent(0.72)).toBe("HIGH");
    expect(calibrateLeadIntent(0.55)).toBe("MEDIUM");
    expect(calibrateLeadIntent(0.38)).toBe("MEDIUM");
    expect(calibrateLeadIntent(0.2)).toBe("LOW");
  });

  it("extracts lead email from email-keyed or fallback fields", () => {
    expect(extractLeadEmail({ workEmail: "vp@acme.io", message: "Hi" })).toBe("vp@acme.io");
    expect(extractLeadEmail({ notes: "Reach me at founder@startup.dev" })).toBe(
      "founder@startup.dev",
    );
    expect(extractLeadEmail({ name: "No email here" })).toBeNull();
  });
});

describe("Async Lead-Intent & Auto-Draft pipeline (End-to-End)", () => {
  it("chains clean spam check into HIGH intent scoring and reply drafting, logging both features", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce(mockCleanSpamResponse())
      .mockResolvedValueOnce(mockHighIntentDraftResponse());
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId, token } = await registerTenantWithWidget(app, "intent-chain");
    await addMessageField(token, widget.id);

    const submitRes = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: {
          name: "Alex",
          email: "alex@enterprise.io",
          message: "Looking for annual pricing and SAML SSO for 50 seats.",
        },
      });

    expect(submitRes.status).toBe(201);
    await waitForPendingSubmissionPipelines();

    expect(generateContent).toHaveBeenCalledTimes(2);

    const stored = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(stored.aiFlaggedSpam).toBe(false);
    expect(stored.aiIntent).toBe("HIGH");
    expect(stored.aiIntentScore).toBe(0.91);
    expect(stored.aiDraftSubject).toBe("Re: Enterprise pricing for 50 seats");
    expect(stored.aiDraftReply).toContain("50-seat enterprise plan");
    expect(stored.aiDraftTone).toBe("professional");
    expect(stored.aiIntentCheckedAt).not.toBeNull();

    const logs = await prisma.aiUsageLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: "asc" },
    });
    expect(logs.map((l) => l.feature)).toEqual(["spam_check", "lead_intent"]);
    expect(logs.every((l) => l.status === "success")).toBe(true);

    const listRes = await request(app)
      .get("/api/dashboard/submissions?spam=clean&intent=HIGH")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.intentCounts).toEqual({
      HIGH: 1,
      MEDIUM: 0,
      LOW: 0,
      unscored: 0,
    });
  });

  it("strictly blocks lead-intent and drafting when heuristic spam short-circuits (0 AI calls)", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId, token } = await registerTenantWithWidget(app, "intent-block-h");
    await addMessageField(token, widget.id);

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: {
          email: "bot@example.com",
          message: "asdfasdfasdf qwerqwerqwer zxcvzxcvzxcv",
        },
      });

    expect(res.status).toBe(201);
    await waitForPendingSubmissionPipelines();

    expect(generateContent).not.toHaveBeenCalled();

    const stored = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(stored.aiFlaggedSpam).toBe(true);
    expect(stored.aiIntent).toBeNull();
    expect(stored.aiDraftReply).toBeNull();
    expect(stored.aiIntentCheckedAt).toBeNull();

    const intentLogs = await prisma.aiUsageLog.count({
      where: { tenantId, feature: "lead_intent" },
    });
    expect(intentLogs).toBe(0);
  });

  it("strictly blocks lead-intent when Gemini flags semantic spam (only 1 AI call total)", async () => {
    const generateContent = vi.fn().mockResolvedValueOnce({
      text: JSON.stringify({
        spamScore: 0.92,
        isSpam: true,
        category: "promotional",
        reason: "Cold SEO backlink solicitation.",
      }),
      usageMetadata: { promptTokenCount: 85, candidatesTokenCount: 20 },
    });
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId, token } = await registerTenantWithWidget(app, "intent-block-s");
    await addMessageField(token, widget.id);

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: {
          email: "seo@agency.biz",
          message: "We offer high DR guest posts for your domain.",
        },
      });

    await waitForPendingSubmissionPipelines();

    expect(generateContent).toHaveBeenCalledTimes(1);

    const stored = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(stored.aiFlaggedSpam).toBe(true);
    expect(stored.aiIntent).toBeNull();
    expect(stored.aiDraftReply).toBeNull();

    const intentLogs = await prisma.aiUsageLog.count({
      where: { tenantId, feature: "lead_intent" },
    });
    expect(intentLogs).toBe(0);
  });

  it("calibrates intent tier from score even if LLM label contradicts numeric score", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce(mockCleanSpamResponse())
      .mockResolvedValueOnce(
        mockHighIntentDraftResponse({
          intent: "LOW",
          intentScore: 0.86,
        }),
      );
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, token } = await registerTenantWithWidget(app, "intent-calib");
    await addMessageField(token, widget.id);

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "cto@company.com", message: "Need quote for 200 licenses." },
      });

    await waitForPendingSubmissionPipelines();

    const stored = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(stored.aiIntent).toBe("HIGH");
    expect(stored.aiIntentScore).toBe(0.86);
  });

  it("fails open when lead_intent Gemini call returns malformed JSON without dropping the lead", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce(mockCleanSpamResponse())
      .mockResolvedValueOnce({ text: "BROKEN_JSON{{" });
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId, token } = await registerTenantWithWidget(app, "intent-failopen");
    await addMessageField(token, widget.id);

    const res = await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "lead@acme.io", message: "Can we book a call?" },
      });

    expect(res.status).toBe(201);
    await waitForPendingSubmissionPipelines();

    const stored = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(stored.aiFlaggedSpam).toBe(false);
    expect(stored.aiIntent).toBeNull();
    expect(stored.aiIntentCheckedAt).toBeNull();

    const failedLog = await prisma.aiUsageLog.findFirst({
      where: { tenantId, feature: "lead_intent", status: "failed" },
    });
    expect(failedLog).not.toBeNull();
  });

  it("auto-triggers lead intent scoring when a false-positive spam submission is marked Not Spam", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          spamScore: 0.85,
          isSpam: true,
          category: "promotional",
          reason: "False positive promo detection.",
        }),
      })
      .mockResolvedValueOnce(mockHighIntentDraftResponse());
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, token } = await registerTenantWithWidget(app, "intent-rescue");
    await addMessageField(token, widget.id);

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: widget.id,
        data: { email: "buyer@corp.io", message: "Interested in enterprise partnership." },
      });
    await waitForPendingSubmissionPipelines();

    const sub = await prisma.submission.findFirstOrThrow({ where: { widgetId: widget.id } });
    expect(sub.aiFlaggedSpam).toBe(true);
    expect(sub.aiIntent).toBeNull();

    const rescueRes = await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/spam`)
      .set("Authorization", `Bearer ${token}`)
      .send({ isSpam: false });
    expect(rescueRes.status).toBe(200);

    await waitForPendingSubmissionPipelines();

    const rescored = await prisma.submission.findUniqueOrThrow({ where: { id: sub.id } });
    expect(rescored.aiFlaggedSpam).toBe(false);
    expect(rescored.aiIntent).toBe("HIGH");
    expect(rescored.aiDraftReply).not.toBeNull();
  });

  it("supports on-demand draft regeneration with tone, blocks spam with 409, saves manual edits, and enforces tenant isolation", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce(mockCleanSpamResponse())
      .mockResolvedValueOnce(mockHighIntentDraftResponse())
      .mockResolvedValueOnce(
        mockHighIntentDraftResponse({
          draftSubject: "Quick follow-up on 50 seats",
          draftReply: "Hi Alex, happy to share pricing for 50 seats. Free tomorrow at 2 PM?",
        }),
      );
    setAiClientForTesting(makeMockClient(generateContent));

    const tenantA = await registerTenantWithWidget(app, "intent-iso-a");
    const tenantB = await registerTenantWithWidget(app, "intent-iso-b");
    await addMessageField(tenantA.token, tenantA.widget.id);

    await request(app)
      .post("/api/submissions")
      .set("X-Forwarded-For", nextIp())
      .send({
        widgetId: tenantA.widget.id,
        data: { email: "alex@enterprise.io", message: "Need 50 seats pricing." },
      });
    await waitForPendingSubmissionPipelines();

    const sub = await prisma.submission.findFirstOrThrow({
      where: { widgetId: tenantA.widget.id },
    });

    const crossGen = await request(app)
      .post(`/api/dashboard/submissions/${sub.id}/generate-draft`)
      .set("Authorization", `Bearer ${tenantB.token}`)
      .send({ tone: "concise" });
    expect(crossGen.status).toBe(404);

    const crossSave = await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/draft`)
      .set("Authorization", `Bearer ${tenantB.token}`)
      .send({ draftSubject: "Hack", draftReply: "Unauthorized edit" });
    expect(crossSave.status).toBe(404);

    const regenRes = await request(app)
      .post(`/api/dashboard/submissions/${sub.id}/generate-draft`)
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({ tone: "concise" });
    expect(regenRes.status).toBe(200);
    expect(regenRes.body.submission.aiDraftTone).toBe("concise");
    expect(regenRes.body.submission.aiDraftSubject).toBe("Quick follow-up on 50 seats");

    const saveRes = await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/draft`)
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({
        draftSubject: "Custom subject from founder",
        draftReply: "Hi Alex, personally jumping in — let us meet at 3 PM IST.",
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.submission.aiDraftSubject).toBe("Custom subject from founder");

    await request(app)
      .patch(`/api/dashboard/submissions/${sub.id}/spam`)
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({ isSpam: true });

    const blockedRes = await request(app)
      .post(`/api/dashboard/submissions/${sub.id}/generate-draft`)
      .set("Authorization", `Bearer ${tenantA.token}`)
      .send({ tone: "friendly" });
    expect(blockedRes.status).toBe(409);
    expect(blockedRes.body.error.code).toBe("SPAM_SUBMISSION");
  });

  it("returns 429 AI_QUOTA_EXCEEDED on manual generate-draft when daily tenant budget is exhausted", async () => {
    const generateContent = vi.fn();
    setAiClientForTesting(makeMockClient(generateContent));

    const { widget, tenantId, token } = await registerTenantWithWidget(app, "intent-quota");

    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_TENANT_LIMIT }, () => ({
        tenantId,
        feature: "lead_intent",
        model: env.GEMINI_MODEL,
        latencyMs: 40,
        status: "success",
      })),
    });

    const sub = await prisma.submission.create({
      data: {
        tenantId,
        widgetId: widget.id,
        ip: "10.0.0.1",
        data: { email: "buyer@acme.io", message: "Looking for enterprise contract." },
        aiFlaggedSpam: false,
      },
    });

    const res = await request(app)
      .post(`/api/dashboard/submissions/${sub.id}/generate-draft`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tone: "professional" });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("AI_QUOTA_EXCEEDED");
    expect(generateContent).not.toHaveBeenCalled();
  });
});
