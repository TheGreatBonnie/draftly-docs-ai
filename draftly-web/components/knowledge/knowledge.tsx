"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { KnowledgeStats } from "./knowledge-stats";
import { KnowledgeSearch } from "./knowledge-search";
import { KnowledgeList } from "./knowledge-list";
import { knowledgeRows } from "./data";

export function Knowledge() {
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
    <div className="flex h-screen overflow-hidden bg-white dark:bg-slate-900">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        activeItem="Knowledge"
      />
      <main className="flex flex-1 flex-col">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={toggleTheme}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
          title="Workspaces"
          subtitle="Knowledge"
        />
        <div className="flex-1 overflow-auto p-6">
          {/* Page header */}
          <div className="mb-6">
            <h1 className="mb-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Knowledge
            </h1>
            <p className="text-sm text-slate-500">
              Explore the evidence and project context Draftly uses to understand
              your product.
            </p>
          </div>

          <KnowledgeStats />
          <KnowledgeSearch />
          <KnowledgeList rows={knowledgeRows} />
        </div>
      </main>
    </div>
  );
}
