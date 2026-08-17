"use client";

import Link from "next/link";
import { GitBranch, Clock } from "lucide-react";
import type { ReviewItem } from "./data";

const priorityStyles: Record<string, { badge: string }> = {
  critical: { badge: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" },
  high: { badge: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  medium: { badge: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
};

const scoreStyles: Record<string, { dot: string; text: string }> = {
  passed: { dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
  warn: { dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  fail: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
};

const priorityLabel: Record<string, string> = {
  critical: "CRIT",
  high: "HIGH",
  medium: "MED",
};

export function ReviewQueueList({ items }: { items: ReviewItem[] }) {
  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Review Queue
        </h2>
        <button className="text-slate-400 transition-colors hover:text-blue-500">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z" />
          </svg>
        </button>
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto">
        {items.map((item, i) => {
          const p = priorityStyles[item.priority];
          const s = scoreStyles[item.score];
          const isActive = i === 0;

          return (
            <Link
              key={item.id}
              href={`/reviews/${item.slug}`}
              className={`block border-b border-slate-100 px-5 py-4 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${
                isActive
                  ? "border-l-4 border-l-blue-600 bg-blue-50/50 dark:bg-blue-950/20"
                  : "border-l-4 border-l-transparent"
              }`}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <h3 className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${p.badge}`}>
                  {priorityLabel[item.priority]}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  {item.sourceType === "pr" ? (
                    <GitBranch className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span>{item.sourceLabel}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                  <span className={s.text}>
                    {item.scoreLabel} ({item.scorePercent}%)
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <button className="rounded border border-slate-200 px-3 py-1 text-sm text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800">
          Previous
        </button>
        <div className="flex items-center gap-1">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              className={`flex h-8 w-8 items-center justify-center rounded font-mono text-[11px] font-medium transition-colors ${
                n === 1
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}>
              {n}
            </button>
          ))}
        </div>
        <button className="rounded border border-slate-200 px-3 py-1 text-sm text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800">
          Next
        </button>
      </div>
    </div>
  );
}
