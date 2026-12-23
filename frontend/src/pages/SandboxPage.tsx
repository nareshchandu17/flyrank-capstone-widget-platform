import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";
import { API_BASE, api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { Submission } from "@/lib/types";
import { SpamBadge } from "@/components/SpamBadge";
import { IntentBadge } from "@/components/IntentBadge";

declare global {
  interface Window {
    __wpUnmountWidget?: (widgetId?: string) => void;
  }
}

interface PresetLead {
  id: string;
  label: string;
  badge: string;
  email: string;
  message: string;
}

const TEST_PRESETS: PresetLead[] = [
  {
    id: "enterprise",
    label: "High-Intent Enterprise",
    badge: "Clean · High",
    email: "vp@acme.io",
    message: "Need annual SSO pricing for 50 seats next month.",
  },
  {
    id: "gibberish",
    label: "Obvious Gibberish",
    badge: "Heuristic Spam",
    email: "bot@spam.test",
    message: "asdfasdfasdf qwerqwerqwer zxcvzxcvzxcv",
  },
  {
    id: "promo",
    label: "Subtle Promo Spam",
    badge: "Semantic Spam",
    email: "growth@seo-agency.biz",
    message: "We can skyrocket your Google rankings with guaranteed backlinks.",
  },
];

interface PublicWidgetMeta {
  id: string;
  title: string;
  displayOptions?: {
    position?: string;
  };
}

export function SandboxPage() {
  const { widgetId } = useParams<{ widgetId: string }>();
  const { tenant } = useAuth();

  const [hostTheme, setHostTheme] = useState<"dark" | "light">("dark");
  const [mountKey, setMountKey] = useState(0);
  const [widgetMeta, setWidgetMeta] = useState<PublicWidgetMeta | null>(null);
  const [sdkStatus, setSdkStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [copiedPresetId, setCopiedPresetId] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [baselineIds, setBaselineIds] = useState<Set<string> | null>(null);
  const [lastObservedSubId, setLastObservedSubId] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollAttemptsRef = useRef(0);
  const inlineHostRef = useRef<HTMLDivElement | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollAttemptsRef.current = 0;
  }, []);

  const fetchSubmissions = useCallback(async () => {
    if (!widgetId || !tenant) return [];
    const res = await api.get<{ items: Submission[] }>(
      `/api/dashboard/submissions?widgetId=${widgetId}&pageSize=10`,
    );
    const items = res.items ?? [];
    setSubmissions(items);
    setBaselineIds((prev) => prev ?? new Set(items.map((item) => item.id)));
    return items;
  }, [widgetId, tenant]);

  const startBurstPoll = useCallback(() => {
    if (!widgetId || !tenant) return;
    stopPolling();
    pollAttemptsRef.current = 0;
    pollTimerRef.current = window.setInterval(async () => {
      pollAttemptsRef.current += 1;
      try {
        const items = await fetchSubmissions();
        const latest = items[0];
        const aiComplete =
          latest &&
          latest.aiSpamCheckedAt != null &&
          (latest.aiFlaggedSpam || latest.aiIntentCheckedAt != null);
        if (aiComplete && pollAttemptsRef.current >= 2) {
          stopPolling();
        }
      } catch {
        // Ignore transient poll errors.
      }
      if (pollAttemptsRef.current >= 10) {
        stopPolling();
      }
    }, 1500);
  }, [fetchSubmissions, stopPolling, tenant, widgetId]);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  // Initial authenticated snapshot load + background watch for new submissions
  useEffect(() => {
    if (!widgetId || !tenant) return;
    fetchSubmissions().catch(() => {});
  }, [fetchSubmissions, tenant, widgetId]);

  // Load widget metadata and mount the real production widget.v1.js
  useEffect(() => {
    if (!widgetId) return;
    let cancelled = false;
    setSdkStatus("loading");

    // Clean any previously mounted instance first
    window.__wpUnmountWidget?.(widgetId);
    if (inlineHostRef.current) {
      inlineHostRef.current.innerHTML = "";
    }

    fetch(`${API_BASE}/api/widgets/${widgetId}/config`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json()) as PublicWidgetMeta;
          setWidgetMeta(data);
        }
      })
      .catch(() => {});

    const script = document.createElement("script");
    script.src = `${API_BASE}/widget.v1.js?id=${widgetId}&sandbox=${mountKey}`;
    script.async = true;
    script.dataset.widgetSandbox = "true";
    script.onload = () => {
      if (!cancelled) setSdkStatus("loaded");
    };
    script.onerror = () => {
      if (!cancelled) setSdkStatus("error");
    };
    document.body.appendChild(script);

    // Lightweight listener: watch when a submission POST finishes from the real SDK
    const originalFetch = window.fetch;
    const wrappedFetch: typeof window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      try {
        const url = typeof args[0] === "string" ? args[0] : args[0] instanceof Request ? args[0].url : String(args[0]);
        const method =
          args[1]?.method ?? (args[0] instanceof Request ? args[0].method : "GET");
        if (url.includes("/api/submissions") && method.toUpperCase() === "POST" && response.status === 201) {
          setLastObservedSubId(`ts-${Date.now()}`);
          if (tenant) {
            fetchSubmissions().catch(() => {});
            startBurstPoll();
          }
        }
      } catch {
        // Never interfere with host fetch calls.
      }
      return response;
    };
    window.fetch = wrappedFetch;

    return () => {
      cancelled = true;
      window.fetch = originalFetch;
      script.remove();
      window.__wpUnmountWidget?.(widgetId);
    };
  }, [fetchSubmissions, mountKey, startBurstPoll, tenant, widgetId]);

  async function applyPreset(preset: PresetLead) {
    // Copy message/email to clipboard as a reliable helper AND auto-fill the mounted SDK inputs
    const emailInput = document.querySelector<HTMLInputElement>(
      `.wp-widget-box input[type="email"], .wp-widget-box input[name*="email" i]`,
    );
    const msgInput = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      `.wp-widget-box textarea, .wp-widget-box input[name*="message" i], .wp-widget-box input[name*="note" i], .wp-widget-box input[name*="comment" i]`,
    );

    if (emailInput) {
      emailInput.value = preset.email;
      emailInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (msgInput) {
      msgInput.value = preset.message;
      msgInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    try {
      await navigator.clipboard.writeText(`${preset.email} — ${preset.message}`);
    } catch {
      // Clipboard optional if auto-fill succeeded.
    }

    setCopiedPresetId(preset.id);
    window.setTimeout(() => setCopiedPresetId((prev) => (prev === preset.id ? null : prev)), 2000);
  }

  const latestSubmission = submissions[0] ?? null;
  const hasNewSubmission =
    Boolean(lastObservedSubId) ||
    (latestSubmission !== null && baselineIds !== null && !baselineIds.has(latestSubmission.id));

  const isDarkHost = hostTheme === "dark";

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111113] px-5 py-3">
        <div className="flex items-center gap-3">
          <Link
            to={widgetId ? `/widgets/${widgetId}` : "/dashboard"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-white/5 hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              / Sandbox
            </span>
            <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-medium text-zinc-200">
              {widgetMeta?.title ?? "Loading widget..."}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/10 bg-[#09090b] p-0.5">
            <button
              type="button"
              onClick={() => setHostTheme("dark")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                isDarkHost ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Moon className="h-3 w-3" />
              Dark Host
            </button>
            <button
              type="button"
              onClick={() => setHostTheme("light")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !isDarkHost ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Sun className="h-3 w-3" />
              Light Host
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMountKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Widget
          </button>

          {widgetId && (
            <a
              href={`/w/${widgetId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
            >
              Open Hosted Link
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </header>

      {/* Split-Screen Workspace */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        {/* Left Pane: Realistic Mock Customer Website */}
        <section className="flex flex-col border-b border-white/10 p-5 lg:border-b-0 lg:border-r">
          {/* 1-Click Test Presets Bar */}
          <div className="mb-4 rounded-lg border border-white/10 bg-[#111113] p-3">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              1-Click Test Presets (Auto-fills &amp; copies)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {TEST_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-lg border border-white/10 bg-[#09090b] p-2.5 text-left transition-colors hover:border-emerald-500/40 hover:bg-white/[0.03]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-zinc-200">
                      {preset.label}
                    </span>
                    {copiedPresetId === preset.id ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3 shrink-0 text-zinc-500" />
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-zinc-500">{preset.badge}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Browser Chrome Mock Customer Site */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-white/10 shadow-2xl">
            <div className="flex items-center gap-2 border-b border-white/10 bg-[#18181b] px-4 py-2.5">
              <div className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-600" />
              </div>
              <div className="mx-auto rounded-md border border-white/10 bg-[#09090b] px-3 py-1 font-mono text-[11px] text-zinc-400">
                https://acme-saas.example
              </div>
            </div>

            <div
              className={`flex-1 p-8 transition-colors ${
                isDarkHost ? "bg-[#0d0d10] text-zinc-100" : "bg-white text-zinc-900"
              }`}
            >
              <nav className="flex items-center justify-between border-b border-current/10 pb-4">
                <span className="text-sm font-semibold tracking-tight">Acme Cloud</span>
                <div className="flex gap-5 text-xs opacity-60">
                  <span>Product</span>
                  <span>Pricing</span>
                  <span>Docs</span>
                </div>
              </nav>

              <div className="mt-10 max-w-lg">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-500">
                  Mock Customer Site
                </p>
                <h1 className="mt-2 text-3xl font-medium tracking-tight">
                  Ship faster with automated infrastructure.
                </h1>
                <p className="mt-3 text-sm leading-relaxed opacity-70">
                  This simulated site loads your real production <code className="font-mono">widget.v1.js</code> script directly. Test submitting leads, spam, or theme behavior without leaving the app.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-current/10 p-4">
                    <p className="font-mono text-lg font-medium">99.99%</p>
                    <p className="mt-0.5 text-xs opacity-60">Global uptime SLA</p>
                  </div>
                  <div className="rounded-lg border border-current/10 p-4">
                    <p className="font-mono text-lg font-medium">&lt; 40ms</p>
                    <p className="mt-0.5 text-xs opacity-60">Edge API latency</p>
                  </div>
                </div>
              </div>

              {/* Inline mount target when widget uses position: "inline" */}
              {widgetId && widgetMeta?.displayOptions?.position === "inline" && (
                <div ref={inlineHostRef} data-widget-host={widgetId} className="mt-8 max-w-md" />
              )}
            </div>
          </div>
        </section>

        {/* Right Pane: Live AI Triage Pipeline Inspector */}
        <aside className="flex flex-col bg-[#09090b] p-5">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                / Live Pipeline
              </p>
              <h2 className="mt-0.5 text-sm font-medium text-zinc-100">
                Triage Inspector
              </h2>
            </div>
            <Link
              to="/submissions"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300"
            >
              Open in Submissions
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* 4-Step Lifecycle */}
          <div className="mt-4 space-y-3">
            {/* 1. SDK Mounted */}
            <div className="rounded-lg border border-white/10 bg-[#111113] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">
                  1. SDK Mounted &amp; Impression Logged
                </span>
                <span
                  className={`font-mono text-[10px] uppercase ${
                    sdkStatus === "loaded"
                      ? "text-emerald-400"
                      : sdkStatus === "error"
                        ? "text-red-400"
                        : "text-amber-400"
                  }`}
                >
                  {sdkStatus === "loaded" ? "Active" : sdkStatus === "error" ? "Error" : "Loading"}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-zinc-500">
                {API_BASE}/widget.v1.js?id={widgetId}
              </p>
            </div>

            {/* 2. Submission Ingested */}
            <div className="rounded-lg border border-white/10 bg-[#111113] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">
                  2. Submission Ingested
                </span>
                <span className="font-mono text-[10px] uppercase text-zinc-400">
                  {hasNewSubmission ? "201 Created" : "Waiting"}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                {hasNewSubmission
                  ? "Latest lead received via POST /api/submissions."
                  : "Submit the embedded widget on the left to watch live triage."}
              </p>
            </div>

            {/* 3. AI Spam Classifier */}
            <div className="rounded-lg border border-white/10 bg-[#111113] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <ShieldAlert className="h-3.5 w-3.5 text-zinc-400" />
                  3. AI Spam Classifier
                </span>
                {tenant && latestSubmission && (
                  <SpamBadge
                    score={latestSubmission.aiSpamScore}
                    flagged={latestSubmission.aiFlaggedSpam}
                    category={latestSubmission.aiSpamCategory}
                    reason={latestSubmission.aiSpamReason}
                    checkedAt={latestSubmission.aiSpamCheckedAt}
                  />
                )}
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                {!tenant
                  ? "Sign in as workspace owner to inspect live AI spam & draft triage."
                  : latestSubmission?.aiSpamReason ?? "Waiting for classification result..."}
              </p>
            </div>

            {/* 4. Lead Intent & Auto-Draft */}
            <div className="rounded-lg border border-white/10 bg-[#111113] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                  4. Lead Intent &amp; Auto-Draft
                </span>
                {tenant && latestSubmission && !latestSubmission.aiFlaggedSpam && (
                  <IntentBadge
                    intent={latestSubmission.aiIntent}
                    score={latestSubmission.aiIntentScore}
                    reason={latestSubmission.aiIntentReason}
                    flaggedSpam={latestSubmission.aiFlaggedSpam}
                  />
                )}
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                {!tenant
                  ? "Sign in as workspace owner to inspect intent score and draft reply."
                  : latestSubmission?.aiFlaggedSpam
                    ? "Skipped — spam submissions never invoke lead intent scoring."
                    : latestSubmission?.aiDraftSubject
                      ? `Draft Subject: "${latestSubmission.aiDraftSubject}"`
                      : "Waiting for clean lead scoring..."}
              </p>
            </div>
          </div>

          {!tenant && (
            <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.02] p-3.5 text-xs text-zinc-400">
              Sign in as workspace owner to inspect live AI spam &amp; draft triage.{" "}
              <Link to="/login" className="font-medium text-emerald-400 hover:underline">
                Sign in →
              </Link>
            </div>
          )}

          {tenant && submissions.length > 0 && (
            <div className="mt-5 flex-1 overflow-hidden">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Recent Submissions ({submissions.length})
              </p>
              <div className="space-y-2 overflow-y-auto pr-1">
                {submissions.slice(0, 5).map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-white/10 bg-[#111113] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] text-zinc-300">
                        {sub.data.email ?? Object.values(sub.data)[0] ?? "Submission"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <SpamBadge
                          score={sub.aiSpamScore}
                          flagged={sub.aiFlaggedSpam}
                          category={sub.aiSpamCategory}
                          reason={sub.aiSpamReason}
                          checkedAt={sub.aiSpamCheckedAt}
                        />
                        {!sub.aiFlaggedSpam && (
                          <IntentBadge
                            intent={sub.aiIntent}
                            score={sub.aiIntentScore}
                            reason={sub.aiIntentReason}
                            flaggedSpam={sub.aiFlaggedSpam}
                          />
                        )}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500">
                      {sub.aiSpamReason ?? sub.aiIntentReason ?? "Pending triage..."}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
