import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export function CTA() {
  const { isAuthenticated } = useAuth();
  const { t } = useLanguage();

  return (
    <section className="border-b border-white/10 bg-[#09090b] py-20 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.4 }}
        className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-6 md:flex-row md:items-end"
      >
        <div className="max-w-xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500">
            / Ready to ship
          </p>
          <h2 className="mt-3 text-3xl font-medium tracking-[-0.025em] text-zinc-100 sm:text-4xl">
            {isAuthenticated ? t.cta.titleAuthed : "Deploy your first widget in under two minutes."}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            {isAuthenticated
              ? t.cta.subtitleAuthed
              : "Create a free workspace, configure your form with AI or a template, and paste one script tag."}
          </p>
        </div>

        <Link
          to={isAuthenticated ? "/dashboard" : "/register"}
          className="group inline-flex shrink-0 items-center gap-2 rounded-md bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-white"
        >
          {isAuthenticated ? t.cta.ctaAuthed : "Start free"}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </motion.div>
    </section>
  );
}
