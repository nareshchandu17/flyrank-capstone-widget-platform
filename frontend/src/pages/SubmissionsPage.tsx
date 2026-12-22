import { SubmissionsTable } from "@/components/SubmissionsTable";

export function SubmissionsPage() {
  return (
    <div>
      <div className="border-b border-zinc-200 pb-6 dark:border-white/10">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">/ Inbox</p>
        <h1 className="mt-1 text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
          Submissions
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Leads collected across all your widgets.
        </p>
      </div>
      <div className="mt-6">
        <SubmissionsTable />
      </div>
    </div>
  );
}
