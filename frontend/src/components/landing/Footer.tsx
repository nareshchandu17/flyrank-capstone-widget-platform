import { Link } from "react-router-dom";
import { useLanguage } from "@/context/LanguageContext";

export function Footer() {
  const { t } = useLanguage();

  const columns = [
    {
      title: t.footer.product,
      links: [
        { label: "Widget Families", href: "#families" },
        { label: "Theme Switcher", href: "#themes" },
        { label: "How It Works", href: "#how-it-works" },
        { label: "FAQ", href: "#faq" },
      ],
    },
    {
      title: t.footer.account,
      links: [
        { label: t.nav.signIn, href: "/login" },
        { label: t.footer.createAccount, href: "/register" },
        { label: "Dashboard", href: "/dashboard" },
      ],
    },
  ];

  return (
    <footer className="bg-[#09090b] py-14">
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col justify-between gap-10 md:flex-row">
          <div>
            <div className="flex items-center gap-2.5 text-zinc-100">
              <span className="flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/[0.04]">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <rect x="1" y="1" width="4.5" height="4.5" fill="currentColor" />
                  <rect x="6.5" y="1" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
                  <rect x="1" y="6.5" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
                  <rect x="6.5" y="6.5" width="4.5" height="4.5" fill="#10b981" />
                </svg>
              </span>
              <span className="text-sm font-medium tracking-tight">Widget Platform</span>
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-zinc-500">
              Embeddable lead-capture infrastructure with CORS isolation, Upstash Redis rate limiting, and AI config generation.
            </p>
          </div>

          <div className="flex gap-16">
            {columns.map((col) => (
              <div key={col.title}>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  {col.title}
                </p>
                <ul className="mt-3 space-y-2">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith("#") ? (
                        <a
                          href={link.href}
                          className="text-xs text-zinc-400 transition-colors hover:text-zinc-100"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          to={link.href}
                          className="text-xs text-zinc-400 transition-colors hover:text-zinc-100"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-6 font-mono text-[11px] text-zinc-600">
          <span>{t.footer.copyright(new Date().getFullYear())}</span>
          <span>runtime: widget.v1.js</span>
        </div>
      </div>
    </footer>
  );
}
