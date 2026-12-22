import type { SpamCategory } from "@/lib/types";

interface Props {
  score: number | null | undefined;
  flagged: boolean | undefined;
  category: SpamCategory | null | undefined;
  reason: string | null | undefined;
  checkedAt: string | null | undefined;
}

const CATEGORY_LABELS: Record<SpamCategory, string> = {
  clean: "Clean",
  gibberish: "Gibberish",
  promotional: "Promo",
  phishing: "Phishing",
  bot_abuse: "Bot Abuse",
  abusive: "Abusive",
  manual: "Manual",
};

export function SpamBadge({ score, flagged, category, reason, checkedAt }: Props) {
  if (!checkedAt && !flagged) {
    return (
      <span
        title="Spam check pending or AI unavailable (failed open)"
        className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
        Unchecked
      </span>
    );
  }

  const pct = score !== null && score !== undefined ? `${Math.round(score * 100)}%` : null;
  const label = category ? CATEGORY_LABELS[category] : flagged ? "Spam" : "Clean";
  const tooltip = reason || (flagged ? "Flagged as spam" : "Passed spam check");

  if (flagged) {
    return (
      <span
        title={tooltip}
        className="inline-flex items-center gap-1.5 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-600 dark:text-rose-300"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
        <span>{label}</span>
        {pct && category !== "manual" && <span className="text-rose-500/80 dark:text-rose-400/80">· {pct}</span>}
      </span>
    );
  }

  return (
    <span
      title={tooltip}
      className="inline-flex items-center gap-1.5 rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
      <span>Clean</span>
      {pct && category !== "manual" && <span className="text-emerald-600/80 dark:text-emerald-400/75">· {pct}</span>}
    </span>
  );
}
