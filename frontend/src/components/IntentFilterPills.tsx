import type { IntentFilter, SubmissionIntentCounts } from "@/lib/types";

interface Props {
  active: IntentFilter;
  counts?: SubmissionIntentCounts;
  disabled?: boolean;
  onChange: (next: IntentFilter) => void;
}

const PILLS: Array<{ id: IntentFilter; label: string; countKey?: keyof SubmissionIntentCounts }> = [
  { id: "all", label: "All Intent" },
  { id: "HIGH", label: "High", countKey: "HIGH" },
  { id: "MEDIUM", label: "Medium", countKey: "MEDIUM" },
  { id: "LOW", label: "Low", countKey: "LOW" },
];

export function IntentFilterPills({ active, counts, disabled, onChange }: Props) {
  if (disabled) return null;

  return (
    <div
      role="group"
      aria-label="Filter leads by buying intent"
      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-950 p-1"
    >
      {PILLS.map((pill) => {
        const isActive = active === pill.id;
        const count = pill.countKey ? counts?.[pill.countKey] : undefined;

        return (
          <button
            key={pill.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(pill.id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <span>{pill.label}</span>
            {typeof count === "number" && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                  pill.id === "HIGH" && count > 0
                    ? "bg-emerald-500/15 text-emerald-300"
                    : isActive
                      ? "bg-white/10 text-zinc-200"
                      : "bg-white/5 text-zinc-500"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
