import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const, delay },
});

interface FamilyCard {
  code: string;
  title: string;
  description: string;
  fields: string[];
  position: string;
  preview: React.ReactNode;
}

const families: FamilyCard[] = [
  {
    code: "WAITLIST",
    title: "Waitlist",
    description: "Pre-launch email capture with optional referral or role qualifier fields.",
    fields: ["email*", "role"],
    position: "inline",
    preview: (
      <div className="space-y-2 rounded-md border border-white/10 bg-[#0b0b0d] p-3">
        <div className="h-2 w-24 rounded-sm bg-zinc-700" />
        <div className="rounded border border-white/10 bg-[#121215] px-2.5 py-1.5 font-mono text-[10px] text-zinc-500">
          name@company.com
        </div>
        <div className="flex justify-end">
          <span className="rounded bg-zinc-100 px-2.5 py-1 text-[10px] font-medium text-zinc-950">
            Join waitlist
          </span>
        </div>
      </div>
    ),
  },
  {
    code: "DEMO",
    title: "Demo Request",
    description: "High-intent B2B qualification with work email, company, and phone inputs.",
    fields: ["name*", "email*", "phone"],
    position: "center",
    preview: (
      <div className="space-y-1.5 rounded-md border border-white/10 bg-[#0b0b0d] p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded border border-white/10 bg-[#121215] px-2 py-1 font-mono text-[10px] text-zinc-500">
            Name
          </div>
          <div className="rounded border border-white/10 bg-[#121215] px-2 py-1 font-mono text-[10px] text-zinc-500">
            Phone
          </div>
        </div>
        <div className="rounded border border-white/10 bg-[#121215] px-2 py-1 font-mono text-[10px] text-zinc-500">
          work@acme.io
        </div>
        <div className="flex items-center justify-between pt-0.5">
          <span className="font-mono text-[10px] text-emerald-400">required: 3</span>
          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-950">
            Book demo
          </span>
        </div>
      </div>
    ),
  },
  {
    code: "FEEDBACK",
    title: "Feedback",
    description: "Lightweight floating collector for bug reports, feature requests, and NPS notes.",
    fields: ["email", "message*"],
    position: "bottom-right",
    preview: (
      <div className="space-y-2 rounded-md border border-white/10 bg-[#0b0b0d] p-3">
        <div className="h-11 rounded border border-white/10 bg-[#121215] p-2 font-mono text-[10px] text-zinc-500">
          Share product feedback...
        </div>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] text-zinc-600">bottom-right</span>
          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-950">
            Send note
          </span>
        </div>
      </div>
    ),
  },
  {
    code: "NEWSLETTER",
    title: "Newsletter",
    description: "Low-friction single-field subscription bar tuned for docs, blogs, and changelogs.",
    fields: ["email*"],
    position: "inline",
    preview: (
      <div className="rounded-md border border-white/10 bg-[#0b0b0d] p-3">
        <div className="mb-2 h-2 w-28 rounded-sm bg-zinc-700" />
        <div className="flex gap-1.5">
          <div className="flex-1 rounded border border-white/10 bg-[#121215] px-2.5 py-1.5 font-mono text-[10px] text-zinc-500">
            you@domain.com
          </div>
          <span className="shrink-0 rounded bg-zinc-100 px-2.5 py-1.5 text-[10px] font-medium text-zinc-950">
            Subscribe
          </span>
        </div>
      </div>
    ),
  },
];

export function FeatureShowcase() {
  return (
    <section id="families" className="border-b border-white/10 bg-[#09090b] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <motion.div {...fadeUp()} className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
              / 01 · Widget Families
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.025em] text-zinc-100 sm:text-4xl">
              Five primitives. One embed runtime.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
            Every family shares the same schema validation, honeypot protection, and CORS-isolated script loader.
          </p>
        </motion.div>

        <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-4">
          {families.map((item, i) => (
            <motion.article
              key={item.code}
              {...fadeUp(i * 0.04)}
              className="flex flex-col bg-[#0d0d0f] p-5 transition-colors hover:bg-[#111113]"
            >
              <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500">
                <span>{item.code}</span>
                <span>{item.position}</span>
              </div>
              <h3 className="mt-3 text-base font-medium tracking-tight text-zinc-100">{item.title}</h3>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-zinc-400">{item.description}</p>

              <div className="mt-4">{item.preview}</div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {item.fields.map((field) => (
                  <span
                    key={field}
                    className="rounded border border-white/[0.08] bg-white/[0.02] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                  >
                    {field}
                  </span>
                ))}
              </div>
            </motion.article>
          ))}

          {/* Wide AI Prompt-to-Widget card */}
          <motion.article
            {...fadeUp(0.16)}
            className="grid grid-cols-1 gap-6 bg-[#0d0d0f] p-6 transition-colors hover:bg-[#111113] md:col-span-2 lg:col-span-4 lg:grid-cols-12 lg:items-center"
          >
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="text-emerald-400">AI Prompt-to-Widget</span>
              </div>
              <h3 className="mt-3 text-xl font-medium tracking-tight text-zinc-100">
                Describe the form. Ship the JSON config.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Turn plain English into validated fields, copy, placement, and theme tokens via <code className="font-mono text-xs text-zinc-300">POST /api/ai/generate-widget</code>. Guarded by per-tenant usage caps.
              </p>
              <Link
                to="/widgets/new"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 transition-colors hover:text-emerald-400"
              >
                Open prompt builder
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-md border border-white/10 bg-[#09090b]">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2 font-mono text-[10px] text-zinc-500">
                  <span>prompt → config</span>
                  <span className="text-emerald-400">200 OK · schema valid</span>
                </div>
                <div className="grid grid-cols-1 divide-y divide-white/[0.08] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">Input</p>
                    <p className="mt-2 font-mono text-[11px] leading-relaxed text-zinc-300">
                      &ldquo;High-contrast enterprise demo request form with phone and work email.&rdquo;
                    </p>
                  </div>
                  <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-zinc-400">
{`{
  "type": "SIGNUP",
  "position": "bottom-right",
  "fields": ["email*", "phone"],
  "theme": { "accent": "#10b981" }
}`}
                  </pre>
                </div>
              </div>
            </div>
          </motion.article>
        </div>
      </div>
    </section>
  );
}
