import { useEffect, useState } from "react";
import { fetchLatestInsights, generateInsights } from "@/lib/insightsApi";
import type { InsightsBriefPayload, InsightsRangeDays } from "@/types/insights";

interface Props {
  widgetId?: string;
  onQuotaChanged?: () => void;
}

const RANGES: Array<{ value: InsightsRangeDays; label: string }> = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
];

const HEALTH_BADGE = {
  strong: {
    label: "Healthy Funnel",
    classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  attention: {
    label: "Needs Attention",
    classes: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  critical: {
    label: "Action Required",
    classes: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
} as const;

const PRIORITY_STYLES = {
  high: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  medium: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  low: "border-white/15 bg-zinc-900 text-zinc-300",
} as const;

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AiInsightsBriefCard({ widgetId, onQuotaChanged }: Props) {
  const [rangeDays, setRangeDays] = useState<InsightsRangeDays>(30);
  const [data, setData] = useState<InsightsBriefPayload | null>(null);
  const [loadingCache, setLoadingCache] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingCache(true);
    setError(null);

    fetchLatestInsights({ rangeDays, widgetId })
      .then((res) => {
        if (active) setData(res.insight);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoadingCache(false);
      });

    return () => {
      active = false;
    };
  }, [rangeDays, widgetId]);

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const res = await generateInsights({ rangeDays, widgetId });
      setData(res.insight);
      if (res.insight.source === "ai") {
        onQuotaChanged?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate insights brief");
    } finally {
      setGenerating(false);
    }
  }

  const health = data ? HEALTH_BADGE[data.brief.healthStatus] : null;

  return (
    <section
      aria-label="AI Insights Brief"
      className="mt-6 rounded-lg border border-zinc-200 bg-white p-5 text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-100"
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-white/10">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
              AI Insights Brief
            </span>
            {health && (
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] ${health.classes}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${health.dot}`} />
                {health.label}
              </span>
            )}
            {data?.isStale && (
              <span className="rounded border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-400">
                New data available
              </span>
            )}
          </div>
          {data && (
            <p className="font-mono text-[10px] text-zinc-500">
              Updated {formatTimestamp(data.generatedAt)} · Last {data.rangeDays} days
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Insights date window"
            className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-white/10 dark:bg-[#0d0d0f]"
          >
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                disabled={generating}
                onClick={() => setRangeDays(r.value)}
                className={`rounded px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  rangeDays === r.value
                    ? "bg-white text-zinc-950 dark:bg-white/[0.1] dark:text-white"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={generating || loadingCache}
            onClick={() => void handleGenerate()}
            className="rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            {generating ? "Analyzing..." : data ? "Refresh Brief" : "Generate Brief"}
          </button>
        </div>
      </div>

      {/* Inline Error Banner */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Body States */}
      {loadingCache ? (
        <div className="mt-4 space-y-2.5">
          <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-100 dark:bg-white/[0.06]" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-100 dark:bg-white/[0.06]" />
        </div>
      ) : !data ? (
        <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-4 sm:flex-row sm:items-center dark:border-white/10 dark:bg-[#09090b]">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-200">
              No brief generated for the last {rangeDays} days yet.
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Synthesizes conversion rates, spam defense, geo trends, and high-intent lead share without exposing lead PII.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* Executive Summary + Spam Note */}
          <div className="space-y-1.5">
            <p className="text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
              {data.brief.executiveSummary}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{data.brief.spamHealthNote}</p>
          </div>

          {/* Grounded SQL Metric Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#09090b]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Clean CVR
              </div>
              <div className="mt-1 font-mono text-base font-medium text-zinc-900 dark:text-white">
                {data.snapshot.totals.conversionRatePct}%
              </div>
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#09090b]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Clean Leads
              </div>
              <div className="mt-1 font-mono text-base font-medium text-zinc-900 dark:text-white">
                {data.snapshot.totals.cleanLeads}
              </div>
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#09090b]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                High Intent
              </div>
              <div className="mt-1 font-mono text-base font-medium text-emerald-600 dark:text-emerald-300">
                {data.snapshot.totals.highIntentLeads}{" "}
                <span className="text-xs font-normal text-zinc-500">
                  ({data.snapshot.totals.highIntentSharePct}%)
                </span>
              </div>
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-white/10 dark:bg-[#09090b]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Spam Rate
              </div>
              <div className="mt-1 font-mono text-base font-medium text-zinc-900 dark:text-zinc-100">
                {data.snapshot.totals.spamRatePct}%
              </div>
            </div>
          </div>

          {/* Key Findings */}
          <div>
            <h3 className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
              Key Findings
            </h3>
            <div className="grid gap-2.5 md:grid-cols-2">
              {data.brief.keyFindings.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className="rounded-md border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#0d0d0f]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-900 dark:text-white">
                      {item.title}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                        item.trend === "up"
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                          : item.trend === "down"
                            ? "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                            : "border-zinc-200 bg-white text-zinc-500 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-400"
                      }`}
                    >
                      {item.metric}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Prioritized Recommendations */}
          <div>
            <h3 className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
              Recommended Actions
            </h3>
            <div className="space-y-2">
              {data.brief.recommendations.map((rec, idx) => (
                <div
                  key={`${rec.action}-${idx}`}
                  className="flex flex-col gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-3.5 sm:flex-row sm:items-start sm:justify-between dark:border-white/10 dark:bg-[#0d0d0f]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${PRIORITY_STYLES[rec.priority]}`}
                      >
                        {rec.priority}
                      </span>
                      {rec.targetWidgetTitle && (
                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {rec.targetWidgetTitle}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {rec.action}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">{rec.expectedImpact}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
