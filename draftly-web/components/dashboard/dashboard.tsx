"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { SystemPulse } from "./system-pulse";
import { DocumentationHealth } from "./documentation-health";
import { QualityGates } from "./quality-gates";
import { ActiveWorkflows } from "./active-workflows";
import { RecentSignals } from "./recent-signals";
import { AgentActivity } from "./agent-activity";
import { RecentDocumentationChanges } from "./documentation-changes";
import { NeedsAttention } from "./needs-attention";
import { SystemActivity } from "./system-activity";

export function Dashboard() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");
  const [workflowRunning, setWorkflowRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("draftly-theme", dark ? "dark" : "light");
    }
  }, [dark]);

  function toggleTheme() {
    setDark((current) => !current);
  }

  function runWorkflow() {
    setWorkflowRunning(true);
    setToast("Documentation workflow started.");
    window.setTimeout(() => setWorkflowRunning(false), 1800);
    window.setTimeout(() => setToast(null), 2600);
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
      />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={toggleTheme}
          dark={dark}
          onRun={runWorkflow}
          workflowRunning={workflowRunning}
        />

        <div className="scrollbar-hide flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto max-w-[1800px] space-y-6">
            <SystemPulse />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <DocumentationHealth />
              <QualityGates />
            </div>

            <ActiveWorkflows />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <RecentSignals query={query} />
              <AgentActivity />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <RecentDocumentationChanges query={query} />
              <NeedsAttention />
            </div>

            <SystemActivity />
          </div>
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <Check className="h-4 w-4 text-emerald-500" />
          {toast}
        </div>
      )}
    </div>
  );
}
