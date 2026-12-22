import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

function BrandMark() {
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/[0.04]">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="4.5" height="4.5" fill="currentColor" />
        <rect x="6.5" y="1" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
        <rect x="1" y="6.5" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
        <rect x="6.5" y="6.5" width="4.5" height="4.5" fill="#10b981" />
      </svg>
    </span>
  );
}

const navLinks = [
  { href: "#families", index: "01", label: "Families" },
  { href: "#themes", index: "02", label: "Themes" },
  { href: "#how-it-works", index: "03", label: "How it works" },
  { href: "#faq", index: "04", label: "FAQ" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, tenant } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const closeMobile = () => setMobileOpen(false);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
        scrolled || mobileOpen
          ? "border-b border-white/10 bg-[#09090b]/90 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5 text-zinc-100" onClick={closeMobile}>
          <BrandMark />
          <span className="text-sm font-medium tracking-tight">Widget Platform</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="group inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100"
            >
              <span className="font-mono text-[10px] text-zinc-600 transition-colors group-hover:text-emerald-400">
                {link.index}
              </span>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 md:flex">
          <LanguageToggle className="text-zinc-400" />
          {isAuthenticated ? (
            <Link
              to="/dashboard"
              className="group inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-white"
            >
              {t.nav.goToDashboard}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100"
              >
                {t.nav.signIn}
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-white"
              >
                {t.nav.startFree}
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageToggle className="text-zinc-400" />
          <button
            type="button"
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-zinc-200 transition-colors hover:bg-white/5"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden border-t border-white/10 bg-[#09090b] md:hidden"
          >
            <div className="flex flex-col gap-1 px-6 py-4">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMobile}
                  className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm text-zinc-300 transition-colors hover:bg-white/5 hover:text-zinc-100"
                >
                  <span className="font-mono text-[11px] text-zinc-500">/ {link.index}</span>
                  {link.label}
                </a>
              ))}
              <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-4">
                {isAuthenticated ? (
                  <Link
                    to="/dashboard"
                    onClick={closeMobile}
                    className="rounded-md bg-zinc-100 px-4 py-2 text-center text-sm font-medium text-zinc-950"
                  >
                    {t.nav.goToDashboard}
                    {tenant ? ` (${tenant.name})` : ""}
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={closeMobile}
                      className="rounded-md border border-white/10 px-4 py-2 text-center text-sm font-medium text-zinc-200 hover:bg-white/5"
                    >
                      {t.nav.signIn}
                    </Link>
                    <Link
                      to="/register"
                      onClick={closeMobile}
                      className="rounded-md bg-zinc-100 px-4 py-2 text-center text-sm font-medium text-zinc-950"
                    >
                      {t.nav.startFree}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
