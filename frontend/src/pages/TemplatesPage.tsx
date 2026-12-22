import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Eye, Plus, Search, X } from "lucide-react";
import { blankTemplate, widgetTemplates, type WidgetTemplate } from "@/lib/templates";
import type { WidgetType } from "@/lib/types";
import { WidgetBox } from "@/components/WidgetPreview";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

const typeFilters: { value: WidgetType | "ALL"; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SIGNUP", label: "Signup" },
  { value: "CTA", label: "CTA" },
  { value: "POPOVER", label: "Popover" },
];

const typeLabels: Record<WidgetType, string> = {
  SIGNUP: "Signup",
  CTA: "CTA",
  POPOVER: "Popover",
};

function TemplateCard({
  template,
  index,
  onPreview,
}: {
  template: WidgetTemplate;
  index: number;
  onPreview: (t: WidgetTemplate) => void;
}) {
  const navigate = useNavigate();
  const opts = template.draft.displayOptions;
  const fieldCount = template.draft.fields.length;
  const isLight = opts.theme === "light";

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1], delay: Math.min(index * 0.035, 0.2) }}
      className="group flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white transition-colors duration-200 hover:border-zinc-300 dark:border-white/10 dark:bg-[#0d0d0f] dark:hover:border-white/25"
    >
      {/* Clean architectural preview stage (zero rainbow gradients, zero clipping) */}
      <div
        onClick={() => onPreview(template)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPreview(template);
          }
        }}
        aria-label={`Preview ${template.name}`}
        className={`relative flex min-h-[250px] cursor-pointer items-center justify-center overflow-hidden border-b p-5 transition-colors duration-200 ${
          isLight
            ? "border-zinc-200 bg-zinc-100/90 dark:border-white/10 dark:bg-[#1a1a1e]"
            : "border-zinc-200 bg-[#09090b] dark:border-white/10 dark:bg-[#09090b]"
        }`}
        style={{
          backgroundImage: isLight
            ? "radial-gradient(rgba(24,24,27,0.08) 1px, transparent 1px)"
            : "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        <div className="w-[260px] origin-center scale-[0.82] transition-transform duration-300 ease-out group-hover:scale-[0.85]">
          <WidgetBox draft={template.draft} staticLayout />
        </div>

        {/* Subtle hover preview trigger */}
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex translate-y-1 items-center gap-1 rounded border border-white/15 bg-[#09090b]/90 px-2 py-1 font-mono text-[10px] text-zinc-200 opacity-0 backdrop-blur-sm transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <Eye className="h-3 w-3" />
          Preview
        </span>
      </div>

      {/* Metadata & actions */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
          <span>{typeLabels[template.draft.type]}</span>
          <span>
            {opts.position} · {fieldCount} {fieldCount === 1 ? "field" : "fields"}
          </span>
        </div>

        <h2 className="mt-2.5 text-[14px] font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
          {template.name}
        </h2>
        <p className="mt-1 flex-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {template.description}
        </p>

        <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3.5 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => navigate(`/widgets/new?template=${template.id}`)}
            className="group/btn flex flex-1 items-center justify-center gap-1.5 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            Use template
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5" />
          </button>
          <button
            type="button"
            onClick={() => onPreview(template)}
            aria-label={`Inspect ${template.name}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:border-white/25 dark:hover:text-zinc-100"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

function BlankSlotCard() {
  const navigate = useNavigate();

  return (
    <motion.button
      layout
      type="button"
      onClick={() => navigate(`/widgets/new?template=${blankTemplate.id}`)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1], delay: 0.16 }}
      className="group flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-transparent p-8 text-center transition-colors duration-200 hover:border-zinc-400 hover:bg-zinc-100/60 dark:border-white/15 dark:hover:border-white/30 dark:hover:bg-white/[0.02]"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-md border border-zinc-300 text-zinc-500 transition-colors group-hover:border-emerald-500/50 group-hover:text-emerald-500 dark:border-white/15 dark:text-zinc-400">
        <Plus className="h-4 w-4" strokeWidth={1.75} />
      </span>
      <p className="mt-4 text-sm font-medium text-zinc-900 dark:text-zinc-100">{blankTemplate.name}</p>
      <p className="mt-1.5 max-w-[220px] text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {blankTemplate.description}
      </p>
      <span className="mt-5 inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500 transition-colors group-hover:text-zinc-900 dark:group-hover:text-zinc-100">
        Open empty builder
        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
      </span>
    </motion.button>
  );
}

function TemplatePreviewModal({
  template,
  onClose,
}: {
  template: WidgetTemplate | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();

  return (
    <AnimatePresence>
      {template && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[3px]"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-white/10 dark:bg-[#111113]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-white/10">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                  {typeLabels[template.draft.type]} · {template.draft.displayOptions.position}
                </p>
                <h2 className="mt-1 text-base font-medium text-zinc-900 dark:text-zinc-100">
                  {template.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview"
                className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Stage */}
            <div
              className={`flex min-h-[320px] items-center justify-center p-8 ${
                template.draft.displayOptions.theme === "light"
                  ? "bg-zinc-100 dark:bg-[#1c1c20]"
                  : "bg-[#09090b]"
              }`}
              style={{
                backgroundImage:
                  template.draft.displayOptions.theme === "light"
                    ? "radial-gradient(rgba(24,24,27,0.08) 1px, transparent 1px)"
                    : "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            >
              <div className="w-full max-w-sm">
                <WidgetBox draft={template.draft} staticLayout />
              </div>
            </div>

            {/* Spec bar + CTA */}
            <div className="flex flex-col justify-between gap-4 border-t border-zinc-200 px-6 py-4 sm:flex-row sm:items-center dark:border-white/10">
              <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-zinc-500">
                <span>
                  theme: <strong className="font-medium text-zinc-800 dark:text-zinc-200">{template.draft.displayOptions.theme}</strong>
                </span>
                <span>
                  fields: <strong className="font-medium text-zinc-800 dark:text-zinc-200">{template.draft.fields.length}</strong>
                </span>
                <span>
                  font: <strong className="font-medium text-zinc-800 dark:text-zinc-200">{template.draft.displayOptions.fontFamily}</strong>
                </span>
                <span>
                  delay: <strong className="font-medium text-zinc-800 dark:text-zinc-200">{template.draft.displayOptions.delaySeconds}s</strong>
                </span>
              </div>
              <Button
                type="button"
                onClick={() => navigate(`/widgets/new?template=${template.id}`)}
                className="shrink-0"
              >
                Use template
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TemplatesPage() {
  const [typeFilter, setTypeFilter] = useState<WidgetType | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [previewTemplate, setPreviewTemplate] = useState<WidgetTemplate | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return widgetTemplates.filter((t) => {
      const matchesType = typeFilter === "ALL" || t.draft.type === typeFilter;
      const matchesSearch =
        q.length === 0 ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [typeFilter, search]);

  return (
    <div>
      {/* Editorial header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-white/10">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            / Library · {widgetTemplates.length} presets
          </p>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
            Templates
          </h1>
          <p className="mt-1 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
            Production-ready layouts rendered live from your widget schema. Pick one to customize copy, fields, and theme tokens.
          </p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-white/10 dark:bg-[#0d0d0f]"
          role="tablist"
          aria-label="Filter templates by type"
        >
          {typeFilters.map((f) => {
            const active = typeFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTypeFilter(f.value)}
                className={`relative rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "text-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="template-filter-indicator"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded border border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.08]"
                  />
                )}
                <span className="relative">{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
            strokeWidth={1.75}
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name or use case..."
            className="pl-8 text-xs"
          />
        </div>
      </div>

      {/* Gallery grid */}
      <motion.div
        layout
        className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <AnimatePresence mode="popLayout">
          {filtered.map((template, i) => (
            <TemplateCard
              key={template.id}
              template={template}
              index={i}
              onPreview={setPreviewTemplate}
            />
          ))}
        </AnimatePresence>

        {typeFilter === "ALL" && search.trim().length === 0 && <BlankSlotCard />}
      </motion.div>

      {filtered.length === 0 && (
        <div className="mt-12 rounded-lg border border-dashed border-zinc-300 px-6 py-14 text-center dark:border-white/15">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">No matching templates</p>
          <p className="mt-1 text-xs text-zinc-500">Try clearing your search or switching the category filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTypeFilter("ALL");
            }}
            className="mt-4 font-mono text-xs text-emerald-500 hover:text-emerald-400"
          >
            Reset filters
          </button>
        </div>
      )}

      <TemplatePreviewModal
        template={previewTemplate}
        onClose={() => setPreviewTemplate(null)}
      />
    </div>
  );
}
