"use client";

import { Plus, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { Sidebar } from "../dashboard/sidebar";
import { Topbar } from "../dashboard/topbar";
import { docRows } from "./data";
import { DocFilters } from "./doc-filters";
import { DocList } from "./doc-list";

export function Documentation() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("All Documents");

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
        activeItem="Documentation"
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
          title="Documentation"
          subtitle="Explore, verify, and manage project documentation"
        />

        <div className="scrollbar-hide flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
            {/* Page header */}
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Documentation
                </h1>
                <p className="text-sm text-slate-500">
                  Explore, verify, and manage project documentation.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <button className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                  <Upload className="h-4 w-4" />
                  Import
                </button>
                <button className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
                  <Plus className="h-4 w-4" />
                  New Document
                </button>
              </div>
            </div>

            {/* Filters */}
            <DocFilters
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
            />

            {/* Document list */}
            <DocList rows={docRows} />
          </div>
        </div>
      </main>
    </div>
  );
}
