import { Boxes, ChevronDown, Home, MoreVertical, X } from "lucide-react";
import Link from "next/link";
import { navGroups, type NavItem } from "./data";

export function Sidebar({
  mobileOpen,
  onClose,
  activeItem = "Dashboard",
}: {
  mobileOpen: boolean;
  onClose: () => void;
  activeItem?: string;
}) {
  return (
    <aside
      className={[
        "fixed inset-y-0 left-0 z-50 flex w-56 flex-shrink-0 flex-col justify-between border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      ].join(" ")}>
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-6 dark:border-slate-800">
          <div className="flex items-center gap-2 text-lg font-semibold tracking-tight text-blue-600">
            <Logo />
            Draftly
          </div>
          <button
            className="lg:hidden"
            onClick={onClose}
            aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-6 p-3">
          <NavLink
            label="Dashboard"
            icon={Home}
            href="/dashboard"
            active={activeItem === "Dashboard"}
          />

          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.label}
                    {...item}
                    active={activeItem === item.label}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 dark:border-slate-800">
        <button className="mb-2 flex w-full items-center justify-between rounded-md border border-slate-200 p-2 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <Boxes className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">RelayOps</div>
              <div className="text-xs text-slate-500">Workspace</div>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 text-slate-400" />
        </button>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <div className="h-8 w-8 flex-shrink-0 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">Bonnie Green</div>
              <div className="truncate text-xs text-slate-500">
                bonnie@relayops.com
              </div>
            </div>
          </div>
          <MoreVertical className="h-5 w-5 text-slate-400" />
        </div>
      </div>
    </aside>
  );
}

function NavLink({
  label,
  icon: Icon,
  badge,
  href = "#",
  active = false,
}: NavItem & { active?: boolean }) {
  return (
    <Link
      href={href}
      className={[
        "group flex items-center justify-between rounded-md px-3 py-2 transition-colors",
        active
          ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
      ].join(" ")}>
      <span className="flex items-center gap-3">
        <Icon
          className={[
            "h-4 w-4",
            active ? "text-blue-600" : "text-slate-400",
          ].join(" ")}
        />
        {label}
      </span>
      {badge && (
        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
          {badge}
        </span>
      )}
    </Link>
  );
}

function Logo() {
  return (
    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 7v10a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V7a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path
        d="M9 7h6M9 11h6M9 15h4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}
