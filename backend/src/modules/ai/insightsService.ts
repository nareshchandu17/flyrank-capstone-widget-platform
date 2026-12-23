import { generateStructuredAi } from "@/lib/ai";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  buildInsightsSnapshot,
  type InsightsAnalyticsSnapshot,
} from "./insightsAggregator";
import {
  aiInsightsBriefSchema,
  type AiInsightsBrief,
  type InsightsRangeDays,
} from "./insightsSchemas";

export interface InsightsBriefPayload {
  id: string | null;
  rangeDays: InsightsRangeDays;
  widgetId: string | null;
  generatedAt: string;
  source: "ai" | "empty_state" | "cache";
  isStale: boolean;
  snapshot: InsightsAnalyticsSnapshot;
  brief: AiInsightsBrief;
}

const INSIGHTS_SYSTEM_INSTRUCTION = `
You are a principal B2B SaaS growth and conversion analyst.
You will receive a JSON analytics snapshot for an embeddable lead-capture widget platform.
Analyze ONLY the exact numbers provided in the snapshot — NEVER invent metrics, percentages, widget names, or countries that do not appear in the snapshot.

Return ONLY valid raw JSON matching this exact structure (no markdown fences or commentary):
{
  "healthStatus": "strong" | "attention" | "critical",
  "executiveSummary": "<concise 2-sentence executive summary referencing exact figures, max 380 chars>",
  "spamHealthNote": "<1-sentence assessment of spam filtering and lead quality, max 200 chars>",
  "keyFindings": [
    {
      "title": "<short 3-6 word headline>",
      "detail": "<concrete observation grounded in snapshot numbers>",
      "metric": "<compact metric callout e.g. '4.2% CVR' or '38% Spam'>",
      "trend": "up" | "down" | "neutral"
    }
  ],
  "recommendations": [
    {
      "priority": "high" | "medium" | "low",
      "action": "<specific, immediately actionable change to widget copy, fields, placement, or follow-up>",
      "expectedImpact": "<concrete expected outcome>",
      "targetWidgetTitle": "<exact widget title from snapshot or null if workspace-wide>"
    }
  ]
}

Rules:
- Provide 2 to 4 keyFindings and 2 to 3 prioritized recommendations.
- Highlight divergences explicitly: e.g., high impressions with low conversion rate, high spam ratio in a specific widget/country, or strong HIGH-intent lead share needing faster follow-up.
- Set healthStatus to "critical" if spamRatePct >= 40 or impressions >= 50 with 0 clean leads; "attention" if conversion dropped or spamRatePct >= 20; otherwise "strong".
- Keep wording crisp, operational, and free of filler adjectives.
`.trim();

function buildEmptyStateBrief(rangeDays: InsightsRangeDays): AiInsightsBrief {
  return {
    healthStatus: "attention",
    executiveSummary: `No widget impressions or submissions were recorded over the last ${rangeDays} days. Embed your widget script on a live page or submit a test lead to unlock AI conversion diagnostics.`,
    spamHealthNote:
      "Spam defense and intent scoring are active and waiting for your first incoming submission.",
    keyFindings: [
      {
        title: "No Traffic Captured Yet",
        detail: `Zero widget impressions were logged in the last ${rangeDays} days across the selected scope.`,
        metric: "0 Views",
        trend: "neutral",
      },
      {
        title: "Zero Leads Recorded",
        detail:
          "No clean or spam submissions exist yet to compute conversion or intent benchmarks.",
        metric: "0 Leads",
        trend: "neutral",
      },
    ],
    recommendations: [
      {
        priority: "high",
        action:
          "Copy your 1-line <script> embed snippet and install it on your highest-traffic landing or pricing page.",
        expectedImpact:
          "Starts recording impressions, geo distribution, and conversion baselines immediately.",
        targetWidgetTitle: null,
      },
      {
        priority: "medium",
        action:
          "Run one clean test lead and one gibberish submission from the live sandbox to verify end-to-end triage.",
        expectedImpact:
          "Confirms spam filtering, intent scoring, and reply drafting before production launch.",
        targetWidgetTitle: null,
      },
    ],
  };
}

/**
 * Returns the most recent persisted brief for (tenantId, rangeDays, widgetId) along with
 * a live `isStale` indicator if new impressions or submissions arrived since generation.
 */
export async function getLatestInsightsBrief(params: {
  tenantId: string;
  rangeDays: InsightsRangeDays;
  widgetId?: string;
}): Promise<InsightsBriefPayload | null> {
  const { tenantId, rangeDays, widgetId } = params;

  const cached = await prisma.aiInsightBrief.findFirst({
    where: {
      tenantId,
      rangeDays,
      widgetId: widgetId ?? null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!cached) {
    return null;
  }

  const currentSnapshot = await buildInsightsSnapshot({ tenantId, rangeDays, widgetId });
  const isStale =
    currentSnapshot.totals.totalSubmissions !== cached.submissionCount ||
    currentSnapshot.totals.impressions !== cached.impressionCount;

  const parsedBrief = aiInsightsBriefSchema.safeParse(cached.briefJson);
  if (!parsedBrief.success) {
    return null;
  }

  return {
    id: cached.id,
    rangeDays,
    widgetId: cached.widgetId,
    generatedAt: cached.createdAt.toISOString(),
    source: "cache",
    isStale,
    snapshot: (cached.snapshotJson as unknown as InsightsAnalyticsSnapshot) ?? currentSnapshot,
    brief: parsedBrief.data,
  };
}

/**
 * Computes a fresh zero-PII analytics snapshot, invokes Gemini Flash-Lite (`feature: 'insights'`),
 * and persists the brief in `ai_insight_briefs`.
 */
export async function generateInsightsBrief(params: {
  tenantId: string;
  rangeDays: InsightsRangeDays;
  widgetId?: string;
}): Promise<InsightsBriefPayload> {
  const { tenantId, rangeDays, widgetId } = params;
  const snapshot = await buildInsightsSnapshot({ tenantId, rangeDays, widgetId });

  if (snapshot.totals.impressions === 0 && snapshot.totals.totalSubmissions === 0) {
    return {
      id: null,
      rangeDays,
      widgetId: widgetId ?? null,
      generatedAt: new Date().toISOString(),
      source: "empty_state",
      isStale: false,
      snapshot,
      brief: buildEmptyStateBrief(rangeDays),
    };
  }

  const userPrompt = [
    `Analyze this ${rangeDays}-day embeddable widget performance snapshot:`,
    JSON.stringify(snapshot, null, 2),
  ].join("\n");

  const aiResult = await generateStructuredAi({
    tenantId,
    feature: "insights",
    systemInstruction: INSIGHTS_SYSTEM_INSTRUCTION,
    prompt: userPrompt,
    schema: aiInsightsBriefSchema,
  });

  if (!aiResult.data) {
    if (aiResult.reason === "budget_exceeded") {
      throw new AppError(
        429,
        "AI_QUOTA_EXCEEDED",
        "Daily AI quota reached. Cached insights remain available until tomorrow.",
      );
    }
    if (aiResult.reason === "disabled") {
      throw new AppError(
        503,
        "AI_DISABLED",
        "AI insights generation is not configured on this server.",
      );
    }
    throw new AppError(
      502,
      "AI_GENERATION_FAILED",
      "AI could not generate an insights brief right now. Please try again.",
    );
  }

  const saved = await prisma.aiInsightBrief.create({
    data: {
      tenantId,
      widgetId: widgetId ?? null,
      rangeDays,
      snapshotJson: snapshot as unknown as object,
      briefJson: aiResult.data as unknown as object,
      model: env.GEMINI_MODEL,
      submissionCount: snapshot.totals.totalSubmissions,
      impressionCount: snapshot.totals.impressions,
    },
  });

  return {
    id: saved.id,
    rangeDays,
    widgetId: saved.widgetId,
    generatedAt: saved.createdAt.toISOString(),
    source: "ai",
    isStale: false,
    snapshot,
    brief: aiResult.data,
  };
}
