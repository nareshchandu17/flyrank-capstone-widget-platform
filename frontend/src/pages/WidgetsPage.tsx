import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Code2,
  ExternalLink,
  LayoutTemplate,
  MousePointerClick,
  Play,
  Plus,
  UserPlus,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { Widget } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { EmptyState, ErrorBanner, PageSpinner } from "@/components/ui/Feedback";
import { EmbedModal } from "@/components/EmbedModal";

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
  const [embedWidget, setEmbedWidget] = useState<Widget | null>(null);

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
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEmbedWidget(widget)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-200 dark:hover:border-white/20 dark:hover:bg-white/[0.06]"
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${
                                  widget.isInstalled ? "bg-emerald-400" : "bg-zinc-500"
                                }`}
                                title={widget.isInstalled ? "Live" : "Waiting"}
                              />
                              <Code2 className="h-3 w-3" />
                              Embed
                            </button>
                            <Link
                              to={`/sandbox/${widget.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                            >
                              <Play className="h-3 w-3" />
                              Test Live
                            </Link>
                            <a
                              href={`/w/${widget.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                            >
                              Hosted Link
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <Link
                              to={`/widgets/${widget.id}`}
                              className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:text-emerald-600 dark:text-zinc-300 dark:hover:text-emerald-400"
                            >
                              Manage
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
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

      {embedWidget && (
        <EmbedModal
          widget={embedWidget}
          onClose={() => setEmbedWidget(null)}
          onWidgetUpdated={(updated) => {
            setWidgets((list) => list?.map((w) => (w.id === updated.id ? updated : w)) ?? list);
            setEmbedWidget(updated);
          }}
        />
      )}
    </div>
  );
}
