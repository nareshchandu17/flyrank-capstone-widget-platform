import type { SpamFilter, SubmissionSpamCounts } from "@/lib/types";

interface Props {
  active: SpamFilter;
  counts?: SubmissionSpamCounts;
  onChange: (next: SpamFilter) => void;
}

const TABS: Array<{ id: SpamFilter; label: string }> = [
  { id: "clean", label: "Inbox" },
  { id: "spam", label: "Spam" },
  { id: "all", label: "All" },
];

export function SpamFilterTabs({ active, counts, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Filter submissions by spam status"
      className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-white/10 dark:bg-[#0d0d0f]"
    >
      {TABS.map((tab) => {
        const isActive = active === tab.id;
        const count = counts?.[tab.id];

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-2 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              isActive
                ? "border border-zinc-200 bg-white text-zinc-950 dark:border-white/10 dark:bg-white/[0.08] dark:text-zinc-100"
                : "border border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <span>{tab.label}</span>
            {typeof count === "number" && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                  tab.id === "spam" && count > 0
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                    : isActive
                      ? "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200"
                      : "bg-zinc-200/70 text-zinc-500 dark:bg-white/5 dark:text-zinc-500"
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
