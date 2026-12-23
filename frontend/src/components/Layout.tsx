import { Link, NavLink, Outlet } from "react-router-dom";
import { LayoutDashboard, LayoutGrid, Inbox, FileCode2, Settings, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/widgets", label: "Widgets", icon: LayoutGrid, end: false },
  { to: "/submissions", label: "Submissions", icon: Inbox, end: false },
  { to: "/templates", label: "Templates", icon: FileCode2, end: false },
];

export function Layout() {
  const { tenant, logout } = useAuth();

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100">
      <aside className="flex h-full w-60 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-white/10 dark:bg-[#0c0c0e]">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-4 dark:border-white/10">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-zinc-300 bg-zinc-100 dark:border-white/15 dark:bg-white/[0.04]">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="4.5" height="4.5" fill="currentColor" />
                <rect x="6.5" y="1" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
                <rect x="1" y="6.5" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.35" />
                <rect x="6.5" y="6.5" width="4.5" height="4.5" fill="#10b981" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
                Widget Platform
              </p>
              <p className="font-mono text-[10px] text-zinc-500">workspace</p>
            </div>
          </Link>
          <ThemeToggle className="text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100" />
        </div>

        <nav className="flex flex-col gap-0.5 px-3 py-4" aria-label="Workspace">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? "bg-zinc-100 text-zinc-950 dark:bg-white/[0.08] dark:text-zinc-100"
                      : "text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-200"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400 dark:text-zinc-500"
                      }`}
                      strokeWidth={1.75}
                    />
                    {item.label}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-zinc-200 px-4 py-4 dark:border-white/10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">{tenant?.name}</p>
              <p className="truncate font-mono text-[10px] text-zinc-500">{tenant?.email}</p>
            </div>
            <Link
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className="shrink-0 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>
          <button
            onClick={logout}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-zinc-50 px-6 py-8 sm:px-10 dark:bg-[#09090b]">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
