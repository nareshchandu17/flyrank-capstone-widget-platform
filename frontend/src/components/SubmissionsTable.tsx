import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Search, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { submissionsToCsv } from "@/lib/csv";
import type { SpamFilter, Submission, SubmissionSpamCounts, Widget } from "@/lib/types";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorBanner, PageSpinner } from "@/components/ui/Feedback";
import { SpamBadge } from "@/components/SpamBadge";
import { SpamFilterTabs } from "@/components/SpamFilterTabs";
import { SubmissionSpamActions } from "@/components/SubmissionSpamActions";

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function primaryLine(data: Record<string, string>) {
  const values = Object.values(data).filter(Boolean);
  return values.slice(0, 2).join(" · ") || "(no data)";
}

export function SubmissionsTable({ widgetId, lockWidget }: { widgetId?: string; lockWidget?: boolean }) {
  const [widgets, setWidgets] = useState<Widget[] | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string>(widgetId ?? "");
  const [spamFilter, setSpamFilter] = useState<SpamFilter>("clean");
  const [counts, setCounts] = useState<SubmissionSpamCounts | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Submission[] | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [detail, setDetail] = useState<Submission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (lockWidget) return;
    api
      .get<{ widgets: Widget[] }>("/api/widgets")
      .then((res) => setWidgets(res.widgets))
      .catch(() => setWidgets([]));
  }, [lockWidget]);

  useEffect(() => {
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
      spam: spamFilter,
    });
    if (selectedWidgetId) params.set("widgetId", selectedWidgetId);
    if (debouncedQuery) params.set("q", debouncedQuery);
    api
      .get<{ items: Submission[]; total: number; counts?: SubmissionSpamCounts }>(
        `/api/dashboard/submissions?${params}`,
      )
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        if (res.counts) setCounts(res.counts);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load submissions"));
  }, [page, selectedWidgetId, debouncedQuery, spamFilter]);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  function onQueryChange(next: string) {
    setQuery(next);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setDebouncedQuery(next.trim());
    }, SEARCH_DEBOUNCE_MS);
  }

  function onWidgetFilterChange(next: string) {
    setSelectedWidgetId(next);
    setPage(1);
  }

  function onSpamFilterChange(next: SpamFilter) {
    setSpamFilter(next);
    setPage(1);
  }

  function handleSubmissionUpdated(updated: Submission) {
    setItems((prev) => {
      if (!prev) return prev;
      const stillMatchesFilter =
        spamFilter === "all" ||
        (spamFilter === "spam" && Boolean(updated.aiFlaggedSpam)) ||
        (spamFilter === "clean" && !updated.aiFlaggedSpam);

      if (!stillMatchesFilter) {
        return prev.filter((item) => item.id !== updated.id);
      }
      return prev.map((item) => (item.id === updated.id ? updated : item));
    });

    if (detail?.id === updated.id) {
      setDetail(updated);
    }

    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
      spam: spamFilter,
    });
    if (selectedWidgetId) params.set("widgetId", selectedWidgetId);
    if (debouncedQuery) params.set("q", debouncedQuery);
    void api
      .get<{ total: number; counts?: SubmissionSpamCounts }>(`/api/dashboard/submissions?${params}`)
      .then((res) => {
        setTotal(res.total);
        if (res.counts) setCounts(res.counts);
      })
      .catch(() => {});
  }

  function exportCsv() {
    if (!items || items.length === 0) return;
    downloadCsv(submissionsToCsv(items), `submissions-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  if (error) return <ErrorBanner message={error} />;
  if (!items) return <PageSpinner />;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SpamFilterTabs active={spamFilter} counts={counts} onChange={onSpamFilterChange} />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
              strokeWidth={1.75}
            />
            <Input
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search name, email, location..."
              className="pl-9 text-xs"
            />
          </div>
          {!lockWidget && (
            <select
              value={selectedWidgetId}
              onChange={(e) => onWidgetFilterChange(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-700 transition-colors focus:border-emerald-500/60 focus:outline-none dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300"
            >
              <option value="">All widgets</option>
              {(widgets ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          )}
          <Button type="button" variant="secondary" onClick={exportCsv} disabled={items.length === 0} className="text-xs">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
      </div>

      <Card className="mt-4 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={
                spamFilter === "spam"
                  ? "No spam caught"
                  : "No submissions found"
              }
              description={
                debouncedQuery
                  ? "No submissions match your search."
                  : spamFilter === "spam"
                    ? "Heuristic and semantic AI spam detections will appear here."
                    : "Leads will show up here once visitors start submitting your widgets."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500 dark:border-white/10">
                  <th className="px-5 py-3 font-medium">Submission</th>
                  {!lockWidget && <th className="px-5 py-3 font-medium">Widget</th>}
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => setDetail(s)}
                    className="cursor-pointer border-b border-zinc-100 last:border-0 hover:bg-zinc-50 dark:border-white/[0.06] dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-3.5">
                      <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                        {primaryLine(s.data)}
                      </p>
                      {s.aiSpamReason && (
                        <p className="mt-0.5 max-w-sm truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {s.aiSpamReason}
                        </p>
                      )}
                    </td>
                    {!lockWidget && (
                      <td className="px-5 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">
                        {s.widgetTitle}
                      </td>
                    )}
                    <td className="px-5 py-3.5">
                      <SpamBadge
                        score={s.aiSpamScore}
                        flagged={s.aiFlaggedSpam}
                        category={s.aiSpamCategory}
                        reason={s.aiSpamReason}
                        checkedAt={s.aiSpamCheckedAt}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-zinc-500">
                      {new Date(s.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <SubmissionSpamActions submission={s} onUpdated={handleSubmissionUpdated} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between font-mono text-xs text-zinc-500">
          <span>
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button type="button" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {detail && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-[2px]"
            onClick={() => setDetail(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-lg border border-zinc-200 bg-white dark:border-white/10 dark:bg-[#111113]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">Submission detail</h2>
                  <SpamBadge
                    score={detail.aiSpamScore}
                    flagged={detail.aiFlaggedSpam}
                    category={detail.aiSpamCategory}
                    reason={detail.aiSpamReason}
                    checkedAt={detail.aiSpamCheckedAt}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-5">
                {detail.aiSpamReason && (
                  <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-white/[0.08] dark:bg-[#09090b] dark:text-zinc-300">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Classifier note: </span>
                    {detail.aiSpamReason}
                  </div>
                )}
                {Object.entries(detail.data).map(([key, value]) => (
                  <div key={key}>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">{key}</p>
                    <p className="mt-0.5 text-sm text-zinc-900 dark:text-zinc-100">{value || "(empty)"}</p>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-4 border-t border-zinc-200 pt-4 dark:border-white/10">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">Widget</p>
                    <p className="mt-0.5 text-xs text-zinc-900 dark:text-zinc-200">{detail.widgetTitle}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">Location</p>
                    <p className="mt-0.5 font-mono text-xs text-zinc-900 dark:text-zinc-200">
                      {detail.country ? `${detail.city ?? ""} ${detail.country}`.trim() : "Unknown"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-white/10">
                  <p className="font-mono text-[10px] text-zinc-500">
                    {new Date(detail.createdAt).toLocaleString()}
                  </p>
                  <SubmissionSpamActions submission={detail} onUpdated={handleSubmissionUpdated} />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
