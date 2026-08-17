import { Bell, Menu, Moon, Play, Search, Sun } from "lucide-react";

export function Topbar({
  query,
  setQuery,
  onMenu,
  onTheme,
  dark,
  onRun,
  workflowRunning,
  title = "Good morning, Bonnie",
  subtitle = "Your documentation system is running smoothly.",
}: {
  query: string;
  setQuery: (value: string) => void;
  onMenu: () => void;
  onTheme: () => void;
  dark: boolean;
  onRun: () => void;
  workflowRunning: boolean;
  title?: string;
  subtitle?: string;
}) {
  return (
    <header className="flex min-h-16 flex-shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onMenu}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h1 className="flex items-center gap-2 truncate text-base font-semibold md:text-lg">
            <Sun className="hidden h-5 w-5 text-amber-500 sm:block" />
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        <div className="hidden items-center gap-2 xl:flex">
          <select className="rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-sm text-slate-700 focus:border-blue-500 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <option>RelayOps</option>
          </select>
          <select className="rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-sm text-slate-700 focus:border-blue-500 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <option>All projects</option>
          </select>
        </div>

        <div className="relative hidden w-56 lg:block">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-10 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            placeholder="Search anything..."
            aria-label="Search dashboard"
          />
          <span className="absolute right-2 top-2 rounded border border-slate-200 bg-white px-1.5 font-mono text-[10px] text-slate-400 dark:border-slate-700 dark:bg-slate-900">
            /
          </span>
        </div>

        <button
          onClick={onTheme}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <button
          className="relative rounded-md p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          aria-label="Notifications">
          <Bell className="h-5 w-5" />
          <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-blue-500 ring-2 ring-white dark:ring-slate-900" />
        </button>

        <button
          onClick={onRun}
          disabled={workflowRunning}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70">
          <Play className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">
            {workflowRunning ? "Starting..." : "Run workflow"}
          </span>
        </button>
      </div>
    </header>
  );
}
