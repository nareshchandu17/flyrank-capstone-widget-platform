import { api } from "@/lib/api";
import type { InsightsBriefPayload, InsightsRangeDays } from "@/types/insights";

export function fetchLatestInsights(params: {
  rangeDays: InsightsRangeDays;
  widgetId?: string;
}): Promise<{ insight: InsightsBriefPayload | null }> {
  const qs = new URLSearchParams({ rangeDays: String(params.rangeDays) });
  if (params.widgetId) qs.set("widgetId", params.widgetId);
  return api.get<{ insight: InsightsBriefPayload | null }>(
    `/api/ai/insights/latest?${qs.toString()}`,
  );
}

export function generateInsights(params: {
  rangeDays: InsightsRangeDays;
  widgetId?: string;
}): Promise<{ insight: InsightsBriefPayload }> {
  return api.post<{ insight: InsightsBriefPayload }>("/api/ai/insights", {
    rangeDays: params.rangeDays,
    ...(params.widgetId ? { widgetId: params.widgetId } : {}),
  });
}
