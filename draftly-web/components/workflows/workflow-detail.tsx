"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "../dashboard/sidebar";
import { Topbar } from "../dashboard/topbar";
import { WorkflowHeader } from "./workflow-header";
import { WorkflowSummary } from "./workflow-summary";
import { ExecutionGraph } from "./execution-graph";
import { ActiveExecution } from "./active-execution";
import { ArtifactsPanel } from "./artifacts-panel";
import { EventLog } from "./event-log";
import { EvidenceCollected } from "./evidence-collected";
import { EvaluationCriteria } from "./evaluation-criteria";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function WorkflowDetail(props: { id: string }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");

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
          title="Workflow Detail"
        />

        <div className="scrollbar-hide flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
            <WorkflowHeader />

            <WorkflowSummary />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="flex flex-col gap-6 xl:col-span-2">
                <ExecutionGraph />
                <ActiveExecution />
                <ArtifactsPanel />
              </div>

              <div className="flex flex-col gap-6">
                <EventLog />
                <EvidenceCollected />
                <EvaluationCriteria />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
