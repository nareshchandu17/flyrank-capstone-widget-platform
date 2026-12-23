export type InsightsRangeDays = 7 | 30 | 90;

export interface InsightFinding {
  title: string;
  detail: string;
  metric: string;
  trend: "up" | "down" | "neutral";
}

export interface InsightRecommendation {
  priority: "high" | "medium" | "low";
  action: string;
  expectedImpact: string;
  targetWidgetTitle?: string | null;
}

export interface AiInsightsBrief {
  healthStatus: "strong" | "attention" | "critical";
  executiveSummary: string;
  spamHealthNote: string;
  keyFindings: InsightFinding[];
  recommendations: InsightRecommendation[];
}

export interface InsightsAnalyticsSnapshot {
  rangeDays: InsightsRangeDays;
  widgetId: string | null;
  windowStartIso: string;
  windowEndIso: string;
  totals: {
    impressions: number;
    totalSubmissions: number;
    cleanLeads: number;
    spamSubmissions: number;
    spamRatePct: number;
    conversionRatePct: number;
    highIntentLeads: number;
    mediumIntentLeads: number;
    lowIntentLeads: number;
    unscoredLeads: number;
    highIntentSharePct: number;
  };
  deltas: {
    impressionsPct: number | null;
    cleanLeadsPct: number | null;
    conversionRatePts: number;
  };
}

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
