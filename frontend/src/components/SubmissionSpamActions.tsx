import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Submission } from "@/lib/types";

interface Props {
  submission: Submission;
  onUpdated: (updated: Submission) => void;
}

export function SubmissionSpamActions({ submission, onUpdated }: Props) {
  const [busy, setBusy] = useState<"toggle" | "recheck" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggleSpam(e: React.MouseEvent) {
    e.stopPropagation();
    setBusy("toggle");
    setError(null);
    try {
      const { submission: updated } = await api.patch<{ submission: Submission }>(
        `/api/dashboard/submissions/${submission.id}/spam`,
        { isSpam: !submission.aiFlaggedSpam },
      );
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update status");
    } finally {
      setBusy(null);
    }
  }

  async function handleRecheck(e: React.MouseEvent) {
    e.stopPropagation();
    setBusy("recheck");
    setError(null);
    try {
      const { submission: updated } = await api.post<{ submission: Submission }>(
        `/api/dashboard/submissions/${submission.id}/recheck-spam`,
        {},
      );
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "AI check failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleToggleSpam}
          className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200 dark:hover:border-white/25 dark:hover:bg-white/[0.06]"
        >
          {busy === "toggle"
            ? "Saving..."
            : submission.aiFlaggedSpam
              ? "Not Spam"
              : "Mark Spam"}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={handleRecheck}
          title="Re-run semantic AI spam classifier"
          className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[10px] text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-900 disabled:opacity-50 dark:border-white/10 dark:bg-[#09090b] dark:text-zinc-400 dark:hover:border-white/25 dark:hover:text-zinc-100"
        >
          {busy === "recheck" ? "Checking..." : "Re-check"}
        </button>
      </div>

      {error && <span className="text-[10px] text-rose-500 dark:text-rose-400">{error}</span>}
    </div>
  );
}
