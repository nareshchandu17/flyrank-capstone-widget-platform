import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy, RotateCcw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

const HERO_SNIPPET = '<script src="https://widget-platform.app/widget.v1.js?id=wdg_8f2a1c" async></script>';

function InteractiveHeroWidget() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid work email address.");
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  function handleReset() {
    setName("");
    setEmail("");
    setCompany("");
    setError(null);
    setSubmitted(false);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-white/10 bg-[#111113]">
      {/* Window chrome */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d0d0f] px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-zinc-700" />
          <span className="h-2 w-2 rounded-full bg-zinc-700" />
          <span className="h-2 w-2 rounded-full bg-zinc-700" />
        </div>
        <span className="font-mono text-[11px] text-zinc-500">live-preview · widget.v1.js</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          active
        </span>
      </div>

      {/* Host canvas simulation */}
      <div className="relative bg-[#0a0a0c] p-6 sm:p-8">
        <div className="pointer-events-none mb-6 flex items-center justify-between border-b border-white/[0.06] pb-3">
          <div className="h-2 w-20 rounded-sm bg-zinc-800" />
          <div className="flex gap-3">
            <div className="h-2 w-10 rounded-sm bg-zinc-800/70" />
            <div className="h-2 w-10 rounded-sm bg-zinc-800/70" />
          </div>
        </div>

        <div className="mx-auto max-w-sm rounded-lg border border-white/12 bg-[#141417] p-6 shadow-2xl shadow-black/40">
          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="py-4"
              >
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </div>
                <h3 className="text-sm font-medium text-zinc-100">Lead captured</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Simulated submission validated for{" "}
                  <span className="font-mono text-zinc-200">{email}</span>. Enriched with GeoIP and logged to your dashboard.
                </p>
                <div className="mt-4 rounded-md border border-white/[0.07] bg-[#0b0b0d] px-3 py-2 font-mono text-[11px] text-zinc-400">
                  POST /api/widgets/wdg_8f2a1c/submit → <span className="text-emerald-400">201</span>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset preview
                </button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleSubmit}
                noValidate
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-medium tracking-tight text-zinc-100">
                      Request early access
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      Join teams shipping isolated lead-capture widgets in minutes.
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    v1.0
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div>
                    <label htmlFor="hero-name" className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Full name
                    </label>
                    <input
                      id="hero-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-md border border-white/10 bg-[#0b0b0d] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="hero-email" className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Work email <span className="text-emerald-500">*</span>
                    </label>
                    <input
                      id="hero-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="alex@company.com"
                      className="w-full rounded-md border border-white/10 bg-[#0b0b0d] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="hero-company" className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Company
                    </label>
                    <input
                      id="hero-company"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Northstar Labs"
                      className="w-full rounded-md border border-white/10 bg-[#0b0b0d] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                {error && <p className="mt-2.5 text-[11px] text-rose-400">{error}</p>}

                <button
                  type="submit"
                  className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-md bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-950 transition-colors hover:bg-white"
                >
                  Submit test lead
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <p className="mt-3 text-center font-mono text-[10px] text-zinc-600">
                  Interactive sandbox · No data leaves your browser
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Footer telemetry bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0d0d0f] px-4 py-2 font-mono text-[10px] text-zinc-500">
        <span>isolation: shadow-dom / cors</span>
        <span>rate-limit: upstash-redis</span>
        <span>gzip: 4.1kb</span>
      </div>
    </div>
  );
}

export function Hero() {
  const { isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(HERO_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <section className="relative border-b border-white/10 bg-[#09090b] pb-20 pt-28 sm:pb-24 sm:pt-36">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:gap-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="lg:col-span-6"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
            / 00 · Embeddable lead-capture infrastructure
          </p>

          <h1 className="mt-5 text-4xl font-medium tracking-[-0.03em] text-zinc-100 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
            Lead-capture widgets engineered for{" "}
            <span className="text-zinc-400">production sites.</span>
          </h1>

          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-zinc-400">
            Generate typed widget configs with AI, paste a single script tag, and collect rate-limited, GeoIP-enriched leads without touching your host app&apos;s CSS or backend.
          </p>

          {/* Primary actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to={isAuthenticated ? "/dashboard" : "/register"}
              className="group inline-flex items-center gap-2 rounded-md bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-white"
            >
              {isAuthenticated ? t.hero.ctaAuthed : "Create free workspace"}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#themes"
              className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.02] px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-zinc-100"
            >
              Try live themes
            </a>
          </div>

          {/* 1-line copyable embed snippet */}
          <div className="mt-8 max-w-xl">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                Single-line embed
              </span>
              {copied && (
                <span className="font-mono text-[10px] text-emerald-400">Copied to clipboard</span>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-md border border-white/10 bg-[#111113] p-1.5 pl-3">
              <code className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-[12px] text-zinc-300">
                {HERO_SNIPPET}
              </code>
              <button
                type="button"
                onClick={copySnippet}
                aria-label="Copy embed snippet"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-2.5 font-mono text-[11px] text-zinc-200 transition-colors hover:bg-white/[0.08]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.08 }}
          className="lg:col-span-6"
        >
          <InteractiveHeroWidget />
        </motion.div>
      </div>
    </section>
  );
}
