import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "How does CORS isolation keep my host site safe?",
    a: "Public embed endpoints are strictly separated from authenticated dashboard APIs. Widgets load asynchronously via widget.v1.js with scoped CORS headers and never expose tenant session cookies or internal dashboard routes to the host page.",
  },
  {
    q: "How does Upstash Redis rate limiting protect submissions?",
    a: "Every public submission and config request is throttled per IP and widget ID using Upstash Redis sliding-window counters. Spam bursts are rejected at the edge with 429 responses before reaching your database.",
  },
  {
    q: "What happens if Redis or an upstream enrichment service is unavailable?",
    a: "The pipeline follows fail-open resilience for non-critical dependencies. If rate-limit storage or GeoIP enrichment temporarily times out, valid lead submissions are still accepted and persisted so you never drop a real customer.",
  },
  {
    q: "Are there usage caps on AI Prompt-to-Widget generation?",
    a: "Yes. Calls to /api/ai/generate-widget are scoped per authenticated tenant with strict request validation and usage caps to prevent runaway token spend while keeping normal widget authoring instant.",
  },
  {
    q: "Can I embed the widget without affecting my site's CSS or performance?",
    a: "Yes. The loader script runs async, injects styles scoped to its own container, and uses zero third-party frontend frameworks on your host page.",
  },
];

function FaqRow({
  index,
  q,
  a,
  open,
  onToggle,
}: {
  index: number;
  q: string;
  a: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-b border-white/10">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 py-5 text-left transition-colors hover:text-white"
      >
        <div className="flex items-baseline gap-4">
          <span className="font-mono text-[11px] text-zinc-600">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-sm font-medium text-zinc-100">{q}</span>
        </div>
        <motion.span
          animate={{ rotate: open ? 45 : 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="shrink-0 text-zinc-500"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <p className="pb-5 pl-8 pr-6 text-sm leading-relaxed text-zinc-400">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="border-b border-white/10 bg-[#09090b] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-4"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
              / 04 · FAQ
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.025em] text-zinc-100">
              Architecture &amp; reliability.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Key guarantees around isolation, rate limiting, fail-open ingestion, and AI quotas.
            </p>
          </motion.div>

          <div className="border-t border-white/10 lg:col-span-8">
            {FAQ_ITEMS.map((item, i) => (
              <FaqRow
                key={item.q}
                index={i}
                q={item.q}
                a={item.a}
                open={openIndex === i}
                onToggle={() => setOpenIndex(openIndex === i ? null : i)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
