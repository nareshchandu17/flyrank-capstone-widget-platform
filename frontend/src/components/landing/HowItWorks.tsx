import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Copy } from "lucide-react";

const SNIPPET = '<script src="https://widget-platform.app/widget.v1.js?id=wdg_8f2a1c" async></script>';

export function HowItWorks() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <section id="how-it-works" className="border-b border-white/10 bg-[#09090b] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.4 }}
          className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end"
        >
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
              / 03 · How It Works
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.025em] text-zinc-100 sm:text-4xl">
              From prompt to production in three steps.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
            No SDK bundle bloat, no iframe layout hacks, and zero backend endpoints to maintain.
          </p>
        </motion.div>

        <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10 md:grid-cols-3">
          {/* Step 01 */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, delay: 0 }}
            className="flex flex-col bg-[#0d0d0f] p-6"
          >
            <span className="font-mono text-xs text-zinc-500">01</span>
            <h3 className="mt-4 text-lg font-medium tracking-tight text-zinc-100">
              Generate with AI
            </h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-400">
              Describe your audience and required fields in plain English. Get a typed schema with theme tokens and copy ready to tweak.
            </p>
            <div className="mt-6 rounded-md border border-white/10 bg-[#09090b] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-300">
              <p className="text-zinc-500">// Prompt input</p>
              <p className="mt-1">&ldquo;Waitlist with name + work email, obsidian theme&rdquo;</p>
              <p className="mt-2.5 text-emerald-400">→ Generated 2 fields · ready</p>
            </div>
          </motion.div>

          {/* Step 02 */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, delay: 0.06 }}
            className="flex flex-col bg-[#0d0d0f] p-6"
          >
            <span className="font-mono text-xs text-zinc-500">02</span>
            <h3 className="mt-4 text-lg font-medium tracking-tight text-zinc-100">
              Paste one script tag
            </h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-400">
              Drop the single async snippet before <code className="font-mono text-xs text-zinc-300">&lt;/body&gt;</code> on any site — Next.js, Framer, Webflow, or plain HTML.
            </p>
            <div className="mt-6 rounded-md border border-white/10 bg-[#09090b] p-3.5">
              <code className="block overflow-x-auto whitespace-nowrap font-mono text-[11px] text-zinc-300">
                {SNIPPET}
              </code>
              <button
                type="button"
                onClick={copy}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-zinc-200 transition-colors hover:bg-white/[0.08]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied snippet
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy tag
                  </>
                )}
              </button>
            </div>
          </motion.div>

          {/* Step 03 */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, delay: 0.12 }}
            className="flex flex-col bg-[#0d0d0f] p-6"
          >
            <span className="font-mono text-xs text-zinc-500">03</span>
            <h3 className="mt-4 text-lg font-medium tracking-tight text-zinc-100">
              Capture, rate-limit &amp; enrich leads
            </h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-400">
              Every submission is validated, checked against honeypot traps, rate-limited with Upstash Redis, and enriched with GeoIP metadata.
            </p>
            <div className="mt-6 space-y-1.5 rounded-md border border-white/10 bg-[#09090b] p-3.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-zinc-400">
                <span>rate-limit</span>
                <span className="text-emerald-400">pass</span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>honeypot</span>
                <span className="text-emerald-400">clean</span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>geo-enrichment</span>
                <span className="text-zinc-200">Berlin, DE</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
