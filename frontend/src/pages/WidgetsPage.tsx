import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, LayoutTemplate, MousePointerClick, Plus, UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { Widget } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { EmptyState, ErrorBanner, PageSpinner } from "@/components/ui/Feedback";

const typeLabels: Record<Widget["type"], string> = {
  SIGNUP: "Signup form",
  CTA: "Call to action",
  POPOVER: "Popover",
};

const typeIcons: Record<Widget["type"], typeof UserPlus> = {
  SIGNUP: UserPlus,
  CTA: MousePointerClick,
  POPOVER: LayoutTemplate,
};

export function WidgetsPage() {
  const [widgets, setWidgets] = useState<Widget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ widgets: Widget[] }>("/api/widgets")
      .then((res) => setWidgets(res.widgets))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load widgets"));
  }, []);

  async function toggleActive(widget: Widget, next: boolean) {
    setTogglingId(widget.id);
    setWidgets((list) => list?.map((w) => (w.id === widget.id ? { ...w, isActive: next } : w)) ?? list);
    try {
      await api.patch(`/api/widgets/${widget.id}`, { isActive: next });
    } catch {
      // Revert on failure — the toggle is optimistic, but the truth is the server's.
      setWidgets((list) => list?.map((w) => (w.id === widget.id ? { ...w, isActive: !next } : w)) ?? list);
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-white/10">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">/ Inventory</p>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
            Widgets
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Create and manage your embeddable widgets.
          </p>
        </div>
        <Link to="/widgets/new">
          <Button>
            <Plus className="h-3.5 w-3.5" />
            New widget
          </Button>
        </Link>
      </div>

      <div className="mt-6">
        {error && <ErrorBanner message={error} />}
        {!error && widgets === null && <PageSpinner />}
        {widgets !== null && widgets.length === 0 && (
          <EmptyState
            title="No widgets yet"
            description="Create your first widget to get an embed snippet you can paste into any site."
            action={
              <Link to="/widgets/new">
                <Button>
                  <Plus className="h-3.5 w-3.5" />
                  New widget
                </Button>
              </Link>
            }
          />
        )}
        {widgets !== null && widgets.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500 dark:border-white/10">
                    <th className="px-5 py-3 font-medium">Title</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Active</th>
                    <th className="px-5 py-3 font-medium">Created</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {widgets.map((widget) => {
                    const Icon = typeIcons[widget.type];
                    return (
                      <tr
                        key={widget.id}
                        className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 dark:border-white/[0.06] dark:hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-sm"
                              style={{ background: widget.displayOptions.primaryColor || "#10b981" }}
                            />
                            <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                              {widget.title}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">
                          <div className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" strokeWidth={1.75} />
                            {typeLabels[widget.type]}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <Switch
                            checked={widget.isActive}
                            disabled={togglingId === widget.id}
                            onChange={(next) => toggleActive(widget, next)}
                            label={`${widget.isActive ? "Deactivate" : "Activate"} ${widget.title}`}
                          />
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                          {new Date(widget.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            to={`/widgets/${widget.id}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 transition-colors hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
                          >
                            Manage
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
