import { motion } from "framer-motion";

interface TabItem {
  value: string;
  label: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export function Tabs({
  items,
  value,
  onChange,
}: {
  items: TabItem[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-1 rounded-md border border-zinc-200 bg-zinc-100 p-1 dark:border-white/10 dark:bg-[#0d0d0f]">
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={`relative flex flex-1 items-center justify-center gap-1.5 rounded px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
              active
                ? "text-zinc-900 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            {active && (
              <motion.span
                layoutId="tab-pill"
                transition={{ type: "spring", stiffness: 450, damping: 36 }}
                className="absolute inset-0 rounded border border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.08]"
              />
            )}
            {Icon && <Icon className="relative h-3.5 w-3.5" strokeWidth={1.75} />}
            <span className="relative">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
