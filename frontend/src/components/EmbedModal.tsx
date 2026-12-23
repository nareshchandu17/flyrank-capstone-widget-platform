import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Play,
  RefreshCw,
  Terminal,
  X,
} from "lucide-react";
import { API_BASE, api } from "@/lib/api";
import type { Widget } from "@/lib/types";
import { Button } from "@/components/ui/Button";

type EmbedTab = "html" | "nextjs" | "hosted";

interface EmbedModalProps {
  widget: Widget;
  onClose: () => void;
  onWidgetUpdated?: (widget: Widget) => void;
}

function formatLastSeen(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function EmbedModal({ widget: initialWidget, onClose, onWidgetUpdated }: EmbedModalProps) {
  const [widget, setWidget] = useState<Widget>(initialWidget);
  const [tab, setTab] = useState<EmbedTab>("html");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setWidget(initialWidget);
  }, [initialWidget]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
  const scriptSrc = `${API_BASE}/widget.v1.js?id=${widget.id}`;
  const htmlSnippet = `<script src="${scriptSrc}" async></script>`;
  const nextjsSnippet = `import Script from "next/script";

export function LeadWidget() {
  return (
    <Script
      src="${scriptSrc}"
      strategy="afterInteractive"
    />
  );
}`;
  const hostedUrl = `${appOrigin}/w/${widget.id}`;

  const impressionCount = widget.impressionCount ?? 0;
  const isInstalled = widget.isInstalled ?? impressionCount > 0;
  const lastSeenLabel = formatLastSeen(widget.lastImpressionAt);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  async function checkStatus() {
    setChecking(true);
    try {
      const res = await api.get<{ widget: Widget }>(`/api/widgets/${widget.id}`);
      setWidget(res.widget);
      onWidgetUpdated?.(res.widget);
    } catch {
      // Leave current state intact on transient refresh errors.
    } finally {
      setChecking(false);
    }
  }

  const tabs: Array<{ id: EmbedTab; label: string; icon: typeof Code2 }> = [
    { id: "html", label: "HTML / Webflow / Framer", icon: Code2 },
    { id: "nextjs", label: "Next.js / React", icon: Terminal },
    { id: "hosted", label: "Hosted Link", icon: Globe },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="embed-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-white/10 bg-[#111113] text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              / Install &amp; Share
            </p>
            <h2
              id="embed-modal-title"
              className="mt-1 truncate text-lg font-medium tracking-tight text-zinc-100"
            >
              {widget.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close embed modal"
            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition-colors hover:border-white/20 hover:bg-white/5 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Live Installation Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
              isInstalled
                ? "border-emerald-500/25 bg-emerald-500/10"
                : "border-amber-500/25 bg-amber-500/10"
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  isInstalled ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <div>
                <p
                  className={`text-xs font-medium ${
                    isInstalled ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {isInstalled
                    ? `Live · ${impressionCount} ${impressionCount === 1 ? "impression" : "impressions"}`
                    : "Waiting for first impression"}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  {isInstalled
                    ? lastSeenLabel
                      ? `Last seen ${lastSeenLabel}`
                      : "Widget script has reported live traffic."
                    : "Open the sandbox or hosted page, or paste the snippet to verify."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={checkStatus}
                disabled={checking}
                className="h-8 px-3 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
                {checking ? "Checking..." : "Check Status"}
              </Button>
              {!isInstalled && (
                <Link
                  to={`/sandbox/${widget.id}`}
                  onClick={onClose}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
                >
                  <Play className="h-3 w-3" />
                  Test in Live Sandbox
                </Link>
              )}
            </div>
          </div>

          {/* Distribution Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-white/10 bg-[#09090b] p-1">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white/10 text-zinc-100"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Snippet Panel */}
          {tab === "html" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-zinc-400">
                  Paste before <code className="font-mono text-zinc-200">&lt;/body&gt;</code> on any site.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => copyText("html", htmlSnippet)}
                  className="h-8 px-3 text-xs"
                >
                  {copiedKey === "html" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#09090b] p-4 font-mono text-xs leading-relaxed text-zinc-200">
                <code>{htmlSnippet}</code>
              </pre>
            </div>
          )}

          {tab === "nextjs" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-zinc-400">
                  Add to your root layout or page component using <code className="font-mono text-zinc-200">next/script</code>.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => copyText("nextjs", nextjsSnippet)}
                  className="h-8 px-3 text-xs"
                >
                  {copiedKey === "nextjs" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#09090b] p-4 font-mono text-xs leading-relaxed text-zinc-200">
                <code>{nextjsSnippet}</code>
              </pre>
            </div>
          )}

          {tab === "hosted" && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                Share this standalone form page directly—no website embed required.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={hostedUrl}
                  aria-label="Hosted widget link"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#09090b] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-emerald-500/50 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => copyText("hosted", hostedUrl)}
                    className="h-9 px-3 text-xs"
                  >
                    {copiedKey === "hosted" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                  <a
                    href={`/w/${widget.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10"
                  >
                    Open Page
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
