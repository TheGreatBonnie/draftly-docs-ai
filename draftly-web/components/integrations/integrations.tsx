"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Plus } from "lucide-react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { IntegrationSummary } from "./integration-summary";
import { ActiveConnections } from "./active-connections";
import { AvailableIntegrations } from "./available-integrations";
import { connections, availableIntegrations } from "./data";

function getInitialDark(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("darkMode") === "true";
}

export function Integrations() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState(getInitialDark);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("darkMode", String(dark));
  }, [dark]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} activeItem="Integrations" />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={() => setDark((d) => !d)}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
          title="Integrations"
          subtitle="Connect Draftly to the systems where your project's knowledge lives."
        />

        <main className="flex-1 overflow-auto p-6">
          {/* Header actions */}
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 className="mb-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Integrations
              </h2>
              <p className="text-sm text-slate-500">
                Connect Draftly to the systems where your project&apos;s knowledge lives.
              </p>
            </div>
            <div className="flex gap-3">
              <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
                <RefreshCw className="h-4 w-4" />
                Refresh Status
              </button>
              <button className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700">
                <Plus className="h-4 w-4" />
                Add Integration
              </button>
            </div>
          </div>

          <IntegrationSummary />
          <ActiveConnections connections={connections} />
          <AvailableIntegrations items={availableIntegrations} />
        </main>
      </div>
    </div>
  );
}
