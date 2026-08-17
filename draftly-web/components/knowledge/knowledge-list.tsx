"use client";

import Link from "next/link";
import type { KnowledgeRow } from "./data";

const statusStyles: Record<string, { badge: string; dot: string }> = {
  verified: {
    badge: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  "needs-verification": {
    badge: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
    dot: "bg-amber-500",
  },
  stale: {
    badge: "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    dot: "bg-slate-400",
  },
};

export function KnowledgeList({ rows }: { rows: KnowledgeRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="grid grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
        <div className="col-span-5">Entity & Description</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-3">Provenance</div>
        <div className="col-span-2 text-right">Last Updated</div>
      </div>

      {/* Rows */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((row) => {
          const s = statusStyles[row.status] ?? statusStyles.verified;

          return (
            <Link
              key={row.id}
              href={`/knowledge/${row.slug}`}
              className="grid grid-cols-12 items-start gap-4 px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
              {/* Entity */}
              <div className="col-span-5">
                <div className="mb-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {row.entity}
                </div>
                <div className="text-sm leading-relaxed text-slate-500">
                  {row.description}
                </div>
              </div>

              {/* Status */}
              <div className="col-span-2">
                <span
                  className={`inline-flex items-center rounded px-2 py-1 font-mono text-[11px] font-medium ${s.badge}`}>
                  <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${s.dot}`} />
                  {row.statusLabel}
                </span>
              </div>

              {/* Provenance */}
              <div className="col-span-3">
                <div className="space-y-1">
                  {row.provenance.map((p, i) => {
                    const Icon = p.icon;
                    return (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 text-[13px] text-slate-500">
                        <Icon className="h-4 w-4" />
                        <span>{p.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Last Updated */}
              <div className="col-span-2 text-right font-mono text-[11px] text-slate-500">
                {row.lastUpdated}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
