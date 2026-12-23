import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { DraftTone, Submission } from "@/lib/types";
import { IntentBadge } from "./IntentBadge";

interface Props {
  submission: Submission | null;
  onClose: () => void;
  onUpdated: (updated: Submission) => void;
}

const TONES: Array<{ id: DraftTone; label: string }> = [
  { id: "professional", label: "Professional" },
  { id: "friendly", label: "Friendly" },
  { id: "concise", label: "Concise" },
];

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function findLeadEmail(data: Record<string, unknown>): string | null {
  for (const [k, v] of Object.entries(data)) {
    if (typeof v === "string" && k.toLowerCase().includes("email")) {
      const m = v.match(EMAIL_RE);
      if (m) return m[0];
    }
  }
  for (const v of Object.values(data)) {
    if (typeof v === "string") {
      const m = v.match(EMAIL_RE);
      if (m) return m[0];
    }
  }
  return null;
}

export function LeadDraftDrawer({ submission, onClose, onUpdated }: Props) {
  const [tone, setTone] = useState<DraftTone>("professional");
  const [subject, setSubject] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState<"generate" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const submissionId = submission?.id;
  const draftSubject = submission?.aiDraftSubject;
  const draftReply = submission?.aiDraftReply;
  const draftTone = submission?.aiDraftTone;

  // Sync local editor whenever the selected submission or its persisted draft changes
  useEffect(() => {
    if (!submissionId) return;
    setSubject(draftSubject ?? "");
    setReply(draftReply ?? "");
    setTone(draftTone ?? "professional");
    setError(null);
    setNotice(null);
    setCopied(false);
  }, [submissionId, draftSubject, draftReply, draftTone]);

  // Close cleanly on Escape
  useEffect(() => {
    if (!submission) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submission, onClose]);

  const leadEmail = useMemo(
    () => (submission ? findLeadEmail(submission.data) : null),
    [submission],
  );

  if (!submission) return null;

  const isDirty =
    subject !== (submission.aiDraftSubject ?? "") ||
    reply !== (submission.aiDraftReply ?? "");

  const hasDraft = subject.trim().length > 0 && reply.trim().length > 0;

  async function handleGenerate(nextTone = tone) {
    if (!submission) return;
    setBusy("generate");
    setError(null);
    setNotice(null);
    try {
      const { submission: updated } = await api.post<{ submission: Submission }>(
        `/api/dashboard/submissions/${submission.id}/generate-draft`,
        { tone: nextTone },
      );
      onUpdated(updated);
      setSubject(updated.aiDraftSubject ?? "");
      setReply(updated.aiDraftReply ?? "");
      setTone(updated.aiDraftTone ?? nextTone);
      setNotice(`Draft generated in ${nextTone} tone.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate reply draft");
    } finally {
      setBusy(null);
    }
  }

  async function handleSave() {
    if (!submission) return;
    if (!subject.trim() || !reply.trim()) {
      setError("Both subject and reply body are required.");
      return;
    }

    setBusy("save");
    setError(null);
    setNotice(null);
    try {
      const { submission: updated } = await api.patch<{ submission: Submission }>(
        `/api/dashboard/submissions/${submission.id}/draft`,
        {
          draftSubject: subject.trim(),
          draftReply: reply.trim(),
        },
      );
      onUpdated(updated);
      setNotice("Draft changes saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save draft");
    } finally {
      setBusy(null);
    }
  }

  async function handleCopy() {
    if (!hasDraft) return;
    const text = `Subject: ${subject.trim()}\n\n${reply.trim()}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard access denied. Copy the text directly from the fields.");
    }
  }

  const mailtoHref =
    leadEmail && hasDraft
      ? `mailto:${encodeURIComponent(leadEmail)}?subject=${encodeURIComponent(
          subject.trim(),
        )}&body=${encodeURIComponent(reply.trim())}`
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lead intent and reply draft"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-zinc-950 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Lead Triage &amp; Reply Draft
              </h2>
              <IntentBadge
                intent={submission.aiIntent}
                score={submission.aiIntentScore}
                reason={submission.aiIntentReason}
                flaggedSpam={submission.aiFlaggedSpam}
              />
            </div>
            <p className="font-mono text-xs text-zinc-400">
              {leadEmail ?? "No email field"} · {submission.widgetTitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reply drawer"
            className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-400 hover:border-white/20 hover:text-white"
          >
            Esc
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Intent rationale */}
          {submission.aiIntentReason && (
            <div className="rounded-lg border border-white/10 bg-zinc-900/60 p-3.5">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Intent Rationale
              </div>
              <p className="text-xs leading-relaxed text-zinc-200">
                {submission.aiIntentReason}
              </p>
            </div>
          )}

          {/* Original submission fields */}
          <div className="rounded-lg border border-white/10 bg-zinc-900/30 p-3.5">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Submitted Payload
            </div>
            <dl className="space-y-1.5 text-xs">
              {Object.entries(submission.data).map(([key, val]) => (
                <div key={key} className="grid grid-cols-[110px_1fr] gap-2">
                  <dt className="truncate font-mono text-zinc-500">{key}</dt>
                  <dd className="break-words text-zinc-200">{String(val ?? "")}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Tone & Generate controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg border border-white/10 bg-zinc-900 p-0.5">
              {TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setTone(t.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    tone === t.id
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy !== null || Boolean(submission.aiFlaggedSpam)}
              onClick={() => void handleGenerate(tone)}
              className="rounded-lg border border-white/15 bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy === "generate"
                ? "Generating..."
                : submission.aiDraftReply
                  ? "Regenerate Draft"
                  : "Generate Draft"}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {notice && !error && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {notice}
            </div>
          )}

          {/* Editable Draft Subject & Body */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="lead-draft-subject"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
              >
                Subject
              </label>
              <input
                id="lead-draft-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={busy !== null}
                placeholder="Re: Your inquiry"
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lead-draft-body"
                className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
              >
                Reply Draft
              </label>
              <textarea
                id="lead-draft-body"
                rows={10}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                disabled={busy !== null}
                placeholder="Click Generate Draft or write a personalized response..."
                className="w-full resize-y rounded-lg border border-white/10 bg-zinc-900 px-3 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder-zinc-500 focus:border-white/30 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasDraft}
              onClick={() => void handleCopy()}
              className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/20 hover:bg-zinc-800 disabled:opacity-40"
            >
              {copied ? "Copied" : "Copy Email"}
            </button>

            {mailtoHref && (
              <a
                href={mailtoHref}
                className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/20 hover:bg-zinc-800"
              >
                Open in Mail
              </a>
            )}
          </div>

          <button
            type="button"
            disabled={!isDirty || busy !== null}
            onClick={() => void handleSave()}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            {busy === "save" ? "Saving..." : "Save Edits"}
          </button>
        </div>
      </div>
    </div>
  );
}
