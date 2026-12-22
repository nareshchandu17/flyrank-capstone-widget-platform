import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { WidgetDraft, WidgetField, WidgetType } from "@/lib/types";

export interface GeneratedWidgetConfig {
  type: WidgetType;
  title: string;
  description?: string;
  buttonText: string;
  fields: WidgetField[];
  displayOptions: Partial<WidgetDraft["displayOptions"]>;
}

interface AiUsageResponse {
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  enabled: boolean;
}

interface Props {
  onApplyConfig: (config: GeneratedWidgetConfig) => void;
  canUndo?: boolean;
  onUndo?: () => void;
}

const PRESET_PROMPTS = [
  "Dark-mode waitlist form for a SaaS launch with name and work email",
  "Minimal light feedback widget for a bakery with email and message",
  "High-contrast enterprise demo request form with phone and company email",
];

export function PromptToWidgetBar({ onApplyConfig, canUndo, onUndo }: Props) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [usage, setUsage] = useState<AiUsageResponse | null>(null);

  const loadUsage = useCallback(async () => {
    try {
      const data = await api.get<AiUsageResponse>("/api/ai/usage");
      setUsage(data);
    } catch {
      // Usage display is non-critical — never block manual widget creation.
    }
  }, []);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  async function handleGenerate() {
    if (loading) return;
    if (prompt.trim().length < 5) {
      setError("Enter at least 5 characters describing your widget.");
      return;
    }

    setLoading(true);
    setError(null);
    setApplied(false);

    try {
      const data = await api.post<{ config: GeneratedWidgetConfig }>("/api/ai/generate-widget", {
        prompt: prompt.trim(),
      });

      onApplyConfig(data.config);
      setApplied(true);
      void loadUsage();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Network error while contacting AI service.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleUndo() {
    onUndo?.();
    setApplied(false);
  }

  return (
    <div className="mb-6 rounded-lg border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-[#111113]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              usage && !usage.enabled ? "bg-zinc-400" : "bg-emerald-500"
            }`}
          />
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-700 dark:text-zinc-300">
            AI Prompt-to-Widget
          </span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">
          {usage
            ? usage.enabled
              ? `${usage.remaining} / ${usage.dailyLimit} left today`
              : "AI disabled on server"
            : "Gemini Flash"}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleGenerate();
            }
          }}
          placeholder="Describe your widget (e.g. Dark-mode SaaS waitlist with name and work email)..."
          disabled={loading}
          className="flex-1 rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-[#09090b] dark:text-zinc-100 dark:placeholder:text-zinc-600"
        />
        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-900 px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
        >
          {loading ? "Generating..." : "Generate"}
          {!loading && <ArrowRight className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESET_PROMPTS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setPrompt(preset)}
            className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-100"
          >
            {preset}
          </button>
        ))}
      </div>

      {(applied || canUndo) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            Draft updated — review the preview and click Create widget when ready.
          </p>
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 font-mono text-[10px] text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/25 dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Undo AI draft
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2.5 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
