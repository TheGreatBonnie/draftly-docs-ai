"use client";

import Link from "next/link";
import { CheckCircle2, AlertTriangle, MoreVertical } from "lucide-react";
import type { DocRow } from "./data";

const statusStyles: Record<string, { badge: string; icon: string }> = {
  published: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
    icon: "text-emerald-500",
  },
  "needs-review": {
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800",
    icon: "text-red-500",
  },
  "needs-verification": {
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
    icon: "text-amber-500",
  },
  stale: {
    badge: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    icon: "text-slate-400",
  },
};

export function DocList({ rows }: { rows: DocRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Table header */}
      <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr_auto] gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
        <div>Document Name</div>
        <div>Status</div>
        <div>Last Updated</div>
        <div>Source</div>
        <div className="w-8" />
      </div>

      {/* Rows */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((row) => {
          const s = statusStyles[row.status] ?? statusStyles.published;
          const Icon = row.sourceIcon;
          const RowIcon =
            row.status === "published"
              ? CheckCircle2
              : row.status === "needs-review"
                ? AlertTriangle
                : row.status === "needs-verification"
                  ? AlertTriangle
                  : AlertTriangle;

          return (
            <Link
              key={row.id}
              href={`/documentation/${row.slug}`}
              className={`group grid grid-cols-[1.5fr_1fr_1fr_1fr_auto] items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                row.highlight === "error"
                  ? "bg-red-50/50 dark:bg-red-950/20"
                  : row.highlight === "warning"
                    ? "bg-amber-50/50 dark:bg-amber-950/20"
                    : ""
              }`}>
              {/* Name */}
              <div className="flex min-w-0 items-center gap-3">
                <RowIcon className={`h-5 w-5 flex-shrink-0 ${s.icon}`} />
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {row.name}
                </span>
              </div>

              {/* Status */}
              <div>
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${s.badge}`}>
                  {row.statusLabel}
                </span>
              </div>

              {/* Last Updated */}
              <div className="text-[11px] font-medium text-slate-500">
                {row.lastUpdated}
              </div>

              {/* Source */}
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                <Icon className="h-4 w-4 opacity-60" />
                {row.source}
              </div>

              {/* Actions */}
              <div className="flex justify-end opacity-0 transition-opacity group-hover:opacity-100">
                <span className="flex h-8 w-8 items-center justify-center rounded border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-600 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300">
                  <MoreVertical className="h-4 w-4" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <span className="text-[11px] font-medium text-slate-500">
          Showing 1-{rows.length} of 127
        </span>
        <div className="flex items-center gap-1">
          <button
            disabled
            className="flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-slate-400 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>
          <button className="flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
