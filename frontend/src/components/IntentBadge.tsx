import type { LeadIntentLevel } from "@/lib/types";

interface Props {
  intent: LeadIntentLevel | null | undefined;
  score: number | null | undefined;
  reason: string | null | undefined;
  flaggedSpam: boolean | undefined;
}

const INTENT_STYLES: Record<
  LeadIntentLevel,
  { border: string; bg: string; text: string; dot: string; label: string }
> = {
  HIGH: {
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    text: "text-emerald-300",
    dot: "bg-emerald-400",
    label: "High Intent",
  },
  MEDIUM: {
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    text: "text-amber-300",
    dot: "bg-amber-400",
    label: "Medium Intent",
  },
  LOW: {
    border: "border-white/15",
    bg: "bg-zinc-900",
    text: "text-zinc-300",
    dot: "bg-zinc-400",
    label: "Low Intent",
  },
};

export function IntentBadge({ intent, score, reason, flaggedSpam }: Props) {
  if (flaggedSpam) {
    return null;
  }

  if (!intent) {
    return (
      <span
        title="Lead intent not scored yet"
        className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-500"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
        Unscored
      </span>
    );
  }

  const style = INTENT_STYLES[intent];
  const pct = score !== null && score !== undefined ? `${Math.round(score * 100)}%` : null;

  return (
    <span
      title={reason || `${style.label} lead`}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${style.border} ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      <span>{style.label}</span>
      {pct && <span className="opacity-75">· {pct}</span>}
    </span>
  );
}
