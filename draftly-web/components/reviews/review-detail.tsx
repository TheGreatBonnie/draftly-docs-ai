"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { ReviewDetailContent } from "./review-detail-content";
import { ReviewDetailSidebar } from "./review-detail-sidebar";
import { reviewDetails } from "./review-detail-data";

export function ReviewDetail({ id }: { id: string }) {
  const review = reviewDetails[id];
  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("draftly-theme", dark ? "dark" : "light");
    }
  }, [dark]);

  function toggleTheme() {
    setDark((current) => !current);
  }

  if (!review) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-500">
        Review not found
      </div>
    );
  }

  const statusStyles: Record<string, string> = {
    "in-review":
      "bg-amber-50 border border-amber-200 text-amber-700 dark:bg-amber-950 dark:border-amber-800 dark:text-amber-300",
    pending:
      "bg-slate-100 border border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400",
    approved:
      "bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-300",
    "changes-requested":
      "bg-red-50 border border-red-200 text-red-700 dark:bg-red-950 dark:border-red-800 dark:text-red-300",
  };

  return (
    <div className="flex h-screen overflow-hidden bg-white dark:bg-slate-900">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        activeItem="Reviews"
      />
      <main className="flex flex-1 flex-col overflow-hidden">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={toggleTheme}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
          title="Reviews"
          subtitle={review.title}
        />

        {/* Contextual Operational Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-900 md:px-5">
          <div className="flex items-center gap-3">
            <button className="rounded border border-transparent p-1.5 text-slate-500 transition-all hover:border-slate-200 hover:bg-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex flex-col">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 md:text-lg">
                  {review.title}
                </h2>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${statusStyles[review.status]}`}>
                  {review.statusLabel}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
              Request Changes
            </button>
            <button className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30">
              Reject
            </button>
            <button className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700">
              <CheckCircle className="h-4 w-4" />
              Approve &amp; Publish
            </button>
          </div>
        </div>

        {/* Two-Column Layout */}
        <div className="flex flex-1 overflow-hidden bg-slate-50 dark:bg-slate-950">
          {/* Center Column: The Diff */}
          <ReviewDetailContent review={review} />

          {/* Right Column: Verification & Quality */}
          <ReviewDetailSidebar review={review} />
        </div>
      </main>
    </div>
  );
}
