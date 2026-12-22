import { type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variantClasses: Record<Variant, string> = {
  primary:
    "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white",
  secondary:
    "bg-white text-zinc-700 border border-zinc-300 hover:bg-zinc-50 dark:bg-white/[0.03] dark:text-zinc-200 dark:border-white/10 dark:hover:bg-white/[0.08] dark:hover:border-white/20",
  danger:
    "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-500/30 dark:hover:bg-rose-950/40",
  ghost:
    "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`}
      {...props}
    />
  );
}
