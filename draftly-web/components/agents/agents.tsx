"use client";

import { Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar } from "../dashboard/sidebar";
import { Topbar } from "../dashboard/topbar";
import { agents } from "./data";
import { AgentFilters } from "./agent-filters";
import { AgentList } from "./agent-list";
import { AgentDetail } from "./agent-detail";

export function Agents() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("Active");
  const [selectedId, setSelectedId] = useState("researcher");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("draftly-theme", dark ? "dark" : "light");
    }
  }, [dark]);

  function toggleTheme() {
    setDark((current) => !current);
  }

  const selected = agents.find((a) => a.id === selectedId) ?? null;

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-sm text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {mobileNavOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden"
        />
      )}

      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        activeItem="Agents"
      />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={toggleTheme}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
          title="Agents"
          subtitle="Observe the agents powering Draftly's documentation engineering system"
        />

        <div className="scrollbar-hide flex min-h-0 flex-1 flex-col overflow-hidden p-4 md:p-6">
          <div className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col gap-6">
            {/* Page header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Agents
                </h1>
                <p className="text-sm text-slate-500">
                  Observe the agents powering Draftly&apos;s documentation engineering system
                </p>
              </div>
              <button className="flex items-center gap-2 rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                <Settings className="h-4 w-4" />
                Agent Configuration
              </button>
            </div>

            {/* Filters */}
            <AgentFilters
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
            />

            {/* List + Detail */}
            <div className="flex min-h-0 flex-1 gap-6 overflow-hidden">
              <AgentList
                agents={agents}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
              <AgentDetail agent={selected} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
