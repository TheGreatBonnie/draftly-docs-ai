"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar } from "../dashboard/sidebar";
import { Topbar } from "../dashboard/topbar";
import { workflowRows } from "./data";
import { WorkflowStatusTabs } from "./workflow-status-tabs";
import { WorkflowFilters } from "./workflow-filters";
import { WorkflowTable } from "./workflow-table";

export function Workflows() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState("Running");
  const [view, setView] = useState<"runs" | "definitions">("runs");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("draftly-theme", dark ? "dark" : "light");
    }
  }, [dark]);

  function toggleTheme() {
    setDark((current) => !current);
  }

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
        activeItem="Workflows"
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
          title="Workflows"
          subtitle="Monitor and manage documentation engineering workflows"
        />

        <div className="scrollbar-hide flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto max-w-[1400px] flex flex-col gap-8">
            <div className="flex flex-col gap-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    Workflows
                  </h1>
                  <p className="text-sm text-slate-500">
                    Monitor and manage documentation engineering workflows
                  </p>
                </div>
                <button className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
                  <Plus className="h-4 w-4" />
                  Create Workflow
                </button>
              </div>

              <WorkflowStatusTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
              />
            </div>

            <WorkflowFilters view={view} onViewChange={setView} />

            <WorkflowTable rows={workflowRows} />
          </div>
        </div>
      </main>
    </div>
  );
}
