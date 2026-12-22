import { useEffect, useState } from "react";
import { Check, Copy, Eye } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { DashboardStats } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

const POLL_MS = 5000;

export function EmbedSnippet({ widgetId }: { widgetId: string }) {
  const [snippet, setSnippet] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [impressions, setImpressions] = useState<number | null>(null);

  useEffect(() => {
    api
      .get<{ snippet: string }>(`/api/widgets/${widgetId}/embed`)
      .then((res) => setSnippet(res.snippet))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load embed snippet"));
  }, [widgetId]);

  useEffect(() => {
    let cancelled = false;
    function poll() {
      api
        .get<DashboardStats>(`/api/dashboard/stats?days=1&widgetId=${widgetId}`)
        .then((res) => {
          if (!cancelled) setImpressions(res.totalImpressions);
        })
        .catch(() => {});
    }
    poll();
    const interval = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [widgetId]);

  async function copy() {
    if (!snippet) return;
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Card>
      <CardHeader
        title="Install on your website"
        subtitle="Paste this one line into any website, right before the closing body tag."
      />
      <div className="p-5">
        {error && <p className="text-sm text-rose-500 dark:text-rose-400">{error}</p>}
        {!error && !snippet && <p className="font-mono text-xs text-zinc-500">Loading snippet...</p>}
        {snippet && (
          <>
            <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-950 p-1.5 pl-3 dark:border-white/10 dark:bg-[#09090b]">
              <code className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-zinc-200">
                {snippet}
              </code>
              <Button type="button" variant="secondary" onClick={copy} className="shrink-0 py-1.5 text-xs">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs dark:border-white/[0.08] dark:bg-[#0d0d0f]">
              <Eye className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.75} />
              {impressions === null ? (
                <span className="text-zinc-500">Checking for views...</span>
              ) : impressions === 0 ? (
                <span className="text-zinc-500">
                  Waiting for the first view. Paste the snippet on a live page to see it here.
                </span>
              ) : (
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  <span className="font-mono tabular-nums text-emerald-500">{impressions}</span> view
                  {impressions === 1 ? "" : "s"} in the last 24 hours
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
