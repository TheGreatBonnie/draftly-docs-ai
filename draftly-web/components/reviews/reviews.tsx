"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { ReviewCounterCards } from "./review-counter-cards";
import { ReviewQueueList } from "./review-queue-list";
import { reviewItems } from "./data";

export function Reviews() {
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
        activeItem="Reviews"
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
          subtitle="Reviews"
        />
        <div className="flex flex-1 flex-col gap-4 overflow-auto p-4">
          {/* Page header */}
          <div className="w-full">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Reviews
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage human-led quality gates and approve documentation changes.
            </p>
          </div>

          {/* Queue column */}
          <div className="flex min-w-[350px] flex-1 flex-col gap-4">
            <ReviewCounterCards />
            <ReviewQueueList items={reviewItems} />
          </div>
        </div>
      </main>
    </div>
  );
}
