import { z } from "zod";

export const insightsRangeDaysSchema = z.coerce
  .number()
  .int()
  .refine((n): n is 7 | 30 | 90 => n === 7 || n === 30 || n === 90, {
    message: "rangeDays must be 7, 30, or 90",
  });

export type InsightsRangeDays = 7 | 30 | 90;

export const generateInsightsRequestSchema = z.object({
  rangeDays: insightsRangeDaysSchema.default(30),
  widgetId: z.string().uuid("widgetId must be a valid UUID").optional(),
});

export const latestInsightsQuerySchema = z.object({
  rangeDays: insightsRangeDaysSchema.default(30),
  widgetId: z.string().uuid("widgetId must be a valid UUID").optional(),
});

export const insightFindingSchema = z.object({
  title: z.string().trim().min(3).max(80),
  detail: z.string().trim().min(10).max(240),
  metric: z.string().trim().min(1).max(40),
  trend: z.enum(["up", "down", "neutral"]),
});

export const insightRecommendationSchema = z.object({
  priority: z.enum(["high", "medium", "low"]),
  action: z.string().trim().min(10).max(200),
  expectedImpact: z.string().trim().min(8).max(160),
  targetWidgetTitle: z.string().trim().max(80).nullable().optional(),
});

export const aiInsightsBriefSchema = z.object({
  healthStatus: z.enum(["strong", "attention", "critical"]),
  executiveSummary: z.string().trim().min(20).max(400),
  spamHealthNote: z.string().trim().min(10).max(220),
  keyFindings: z.array(insightFindingSchema).min(2).max(4),
  recommendations: z.array(insightRecommendationSchema).min(2).max(3),
});

export type AiInsightsBrief = z.infer<typeof aiInsightsBriefSchema>;
