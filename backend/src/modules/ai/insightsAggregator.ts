import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { InsightsRangeDays } from "./insightsSchemas";

export interface WidgetMetricRow {
  widgetId: string;
  title: string;
  type: string;
  impressions: number;
  totalSubmissions: number;
  cleanLeads: number;
  spamSubmissions: number;
  highIntentLeads: number;
  conversionRatePct: number;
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
  previousPeriod: {
    impressions: number;
    cleanLeads: number;
    spamSubmissions: number;
    conversionRatePct: number;
  };
  deltas: {
    impressionsPct: number | null;
    cleanLeadsPct: number | null;
    conversionRatePts: number;
  };
  spamCategories: Array<{ category: string; count: number }>;
  topCountries: Array<{
    country: string;
    totalSubmissions: number;
    cleanLeads: number;
    spamSubmissions: number;
  }>;
  widgets: WidgetMetricRow[];
}

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

function computePctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

/**
 * Builds a deterministic, zero-PII analytics snapshot for a tenant (and optional widget).
 * NOTE: Never selects `Submission.data` so raw customer PII never leaves PostgreSQL.
 */
export async function buildInsightsSnapshot(params: {
  tenantId: string;
  rangeDays: InsightsRangeDays;
  widgetId?: string;
}): Promise<InsightsAnalyticsSnapshot> {
  const { tenantId, rangeDays, widgetId } = params;

  const widgets = await prisma.widget.findMany({
    where: {
      tenantId,
      ...(widgetId ? { id: widgetId } : {}),
    },
    select: {
      id: true,
      title: true,
      type: true,
    },
  });

  if (widgetId && widgets.length === 0) {
    throw new AppError(404, "WIDGET_NOT_FOUND", "Widget not found");
  }

  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const currentStart = new Date(now.getTime() - rangeDays * msPerDay);
  const previousStart = new Date(currentStart.getTime() - rangeDays * msPerDay);

  const widgetIds = widgets.map((w) => w.id);

  if (widgetIds.length === 0) {
    return emptySnapshot(rangeDays, widgetId ?? null, currentStart, now);
  }

  // Fetch lightweight scalar rows only (no PII `data` column)
  const [currentSubmissions, previousSubmissions, currentImpressions, previousImpressionCount] =
    await Promise.all([
      prisma.submission.findMany({
        where: {
          tenantId,
          widgetId: { in: widgetIds },
          createdAt: { gte: currentStart, lte: now },
        },
        select: {
          widgetId: true,
          aiFlaggedSpam: true,
          aiSpamCategory: true,
          aiIntent: true,
          country: true,
        },
      }),
      prisma.submission.findMany({
        where: {
          tenantId,
          widgetId: { in: widgetIds },
          createdAt: { gte: previousStart, lt: currentStart },
        },
        select: {
          aiFlaggedSpam: true,
        },
      }),
      prisma.impression.findMany({
        where: {
          widgetId: { in: widgetIds },
          createdAt: { gte: currentStart, lte: now },
        },
        select: {
          widgetId: true,
        },
      }),
      prisma.impression.count({
        where: {
          widgetId: { in: widgetIds },
          createdAt: { gte: previousStart, lt: currentStart },
        },
      }),
    ]);

  const impressionsByWidget = new Map<string, number>();
  for (const imp of currentImpressions) {
    impressionsByWidget.set(imp.widgetId, (impressionsByWidget.get(imp.widgetId) ?? 0) + 1);
  }

  let cleanLeads = 0;
  let spamSubmissions = 0;
  let highIntentLeads = 0;
  let mediumIntentLeads = 0;
  let lowIntentLeads = 0;
  let unscoredLeads = 0;

  const spamCategoryCounts = new Map<string, number>();
  const countryMap = new Map<string, { total: number; clean: number; spam: number }>();
  const widgetSubMap = new Map<
    string,
    { total: number; clean: number; spam: number; high: number }
  >();

  for (const sub of currentSubmissions) {
    const wStats = widgetSubMap.get(sub.widgetId) ?? { total: 0, clean: 0, spam: 0, high: 0 };
    wStats.total += 1;

    const countryKey = sub.country?.trim() || "Unknown";
    const cStats = countryMap.get(countryKey) ?? { total: 0, clean: 0, spam: 0 };
    cStats.total += 1;

    if (sub.aiFlaggedSpam) {
      spamSubmissions += 1;
      wStats.spam += 1;
      cStats.spam += 1;
      const cat = sub.aiSpamCategory || "unclassified";
      spamCategoryCounts.set(cat, (spamCategoryCounts.get(cat) ?? 0) + 1);
    } else {
      cleanLeads += 1;
      wStats.clean += 1;
      cStats.clean += 1;

      if (sub.aiIntent === "HIGH") {
        highIntentLeads += 1;
        wStats.high += 1;
      } else if (sub.aiIntent === "MEDIUM") {
        mediumIntentLeads += 1;
      } else if (sub.aiIntent === "LOW") {
        lowIntentLeads += 1;
      } else {
        unscoredLeads += 1;
      }
    }

    widgetSubMap.set(sub.widgetId, wStats);
    countryMap.set(countryKey, cStats);
  }

  const totalSubmissions = currentSubmissions.length;
  const totalImpressions = currentImpressions.length;
  const conversionRatePct = roundPct(cleanLeads, totalImpressions);

  let prevCleanLeads = 0;
  let prevSpamSubmissions = 0;
  for (const prev of previousSubmissions) {
    if (prev.aiFlaggedSpam) prevSpamSubmissions += 1;
    else prevCleanLeads += 1;
  }
  const prevConversionRatePct = roundPct(prevCleanLeads, previousImpressionCount);

  const widgetRows: WidgetMetricRow[] = widgets
    .map((w) => {
      const imp = impressionsByWidget.get(w.id) ?? 0;
      const subs = widgetSubMap.get(w.id) ?? { total: 0, clean: 0, spam: 0, high: 0 };
      return {
        widgetId: w.id,
        title: w.title,
        type: w.type,
        impressions: imp,
        totalSubmissions: subs.total,
        cleanLeads: subs.clean,
        spamSubmissions: subs.spam,
        highIntentLeads: subs.high,
        conversionRatePct: roundPct(subs.clean, imp),
      };
    })
    .sort((a, b) => b.impressions - a.impressions || b.totalSubmissions - a.totalSubmissions)
    .slice(0, 10);

  const spamCategories = Array.from(spamCategoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const topCountries = Array.from(countryMap.entries())
    .map(([country, stats]) => ({
      country,
      totalSubmissions: stats.total,
      cleanLeads: stats.clean,
      spamSubmissions: stats.spam,
    }))
    .sort((a, b) => b.totalSubmissions - a.totalSubmissions)
    .slice(0, 8);

  return {
    rangeDays,
    widgetId: widgetId ?? null,
    windowStartIso: currentStart.toISOString(),
    windowEndIso: now.toISOString(),
    totals: {
      impressions: totalImpressions,
      totalSubmissions,
      cleanLeads,
      spamSubmissions,
      spamRatePct: roundPct(spamSubmissions, totalSubmissions),
      conversionRatePct,
      highIntentLeads,
      mediumIntentLeads,
      lowIntentLeads,
      unscoredLeads,
      highIntentSharePct: roundPct(highIntentLeads, cleanLeads),
    },
    previousPeriod: {
      impressions: previousImpressionCount,
      cleanLeads: prevCleanLeads,
      spamSubmissions: prevSpamSubmissions,
      conversionRatePct: prevConversionRatePct,
    },
    deltas: {
      impressionsPct: computePctDelta(totalImpressions, previousImpressionCount),
      cleanLeadsPct: computePctDelta(cleanLeads, prevCleanLeads),
      conversionRatePts: Number((conversionRatePct - prevConversionRatePct).toFixed(1)),
    },
    spamCategories,
    topCountries,
    widgets: widgetRows,
  };
}

function emptySnapshot(
  rangeDays: InsightsRangeDays,
  widgetId: string | null,
  start: Date,
  end: Date,
): InsightsAnalyticsSnapshot {
  return {
    rangeDays,
    widgetId,
    windowStartIso: start.toISOString(),
    windowEndIso: end.toISOString(),
    totals: {
      impressions: 0,
      totalSubmissions: 0,
      cleanLeads: 0,
      spamSubmissions: 0,
      spamRatePct: 0,
      conversionRatePct: 0,
      highIntentLeads: 0,
      mediumIntentLeads: 0,
      lowIntentLeads: 0,
      unscoredLeads: 0,
      highIntentSharePct: 0,
    },
    previousPeriod: {
      impressions: 0,
      cleanLeads: 0,
      spamSubmissions: 0,
      conversionRatePct: 0,
    },
    deltas: {
      impressionsPct: null,
      cleanLeadsPct: null,
      conversionRatePts: 0,
    },
    spamCategories: [],
    topCountries: [],
    widgets: [],
  };
}
