interface BarListItem {
  label: string;
  value: number;
}

export function BarList({ items, emptyLabel }: { items: BarListItem[]; emptyLabel: string }) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-xs text-zinc-500">{emptyLabel}</p>;
  }

  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-3">
          <span
            className="w-36 shrink-0 truncate text-xs text-zinc-600 dark:text-zinc-400"
            title={item.label}
          >
            {item.label}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${Math.max(4, (item.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-8 shrink-0 text-right font-mono text-xs font-medium tabular-nums text-zinc-900 dark:text-zinc-200">
            {item.value}
          </span>
        </li>
      ))}
    </ul>
  );
}
