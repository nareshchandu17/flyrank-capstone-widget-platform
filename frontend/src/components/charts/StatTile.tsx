import { AnimatedNumber } from "@/components/charts/AnimatedNumber";

export function StatTile({
  label,
  value,
  format,
}: {
  label: string;
  value: number | string;
  format?: (n: number) => string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-4 py-4 dark:border-white/10 dark:bg-[#111113]">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-medium tracking-tight tabular-nums text-zinc-900 dark:text-zinc-100">
        {typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
      </p>
    </div>
  );
}
