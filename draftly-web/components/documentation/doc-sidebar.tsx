"use client";

import { GitCompare, History, Pencil } from "lucide-react";
import type { DocDetail } from "./doc-detail-data";

const statusDot: Record<string, string> = {
  published: "bg-emerald-500",
  "needs-review": "bg-red-500",
  "needs-verification": "bg-amber-500",
  stale: "bg-slate-400",
};

export function DocSidebar({ doc }: { doc: DocDetail }) {
  return (
    <div className="flex w-80 flex-shrink-0 flex-col border-l border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
      {/* Actions */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
        <button className="flex flex-1 items-center justify-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700">
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </button>
        <button className="flex flex-1 items-center justify-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
          <GitCompare className="h-3.5 w-3.5" />
          Diff
        </button>
        <button className="flex w-full items-center justify-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
          <History className="h-3.5 w-3.5" />
          View History
        </button>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        {/* Document Status */}
        <section>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Document Status
          </h3>
          <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-2 flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${statusDot[doc.status]}`} />
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {doc.statusLabel}
              </span>
            </div>
            <div className="space-y-1 text-sm text-slate-500">
              <div className="flex justify-between">
                <span>Last updated:</span>
                <span className="font-mono text-[11px]">{doc.lastUpdated}</span>
              </div>
              <div className="flex justify-between">
                <span>Trigger:</span>
                <a
                  href={doc.triggerHref}
                  className="font-mono text-[11px] text-blue-600 hover:underline dark:text-blue-400">
                  {doc.trigger}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Quality Metrics */}
        <section>
          <h3 className="mb-3 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
            </svg>
            Quality Metrics
          </h3>
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                DeepEval Pass
              </span>
              <svg className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
            </div>
            <div className="space-y-3 p-3">
              {doc.qualityMetrics.map((m) => (
                <div key={m.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">
                      {m.label}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {m.value}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${m.color}`}
                      style={{ width: `${m.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Provenance Trail */}
        <section>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Provenance Trail
          </h3>
          <div className="relative ml-2 space-y-6 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
            {doc.provenance.map((node, i) => (
              <div key={i} className="relative">
                <div
                  className={`absolute -left-[17px] top-1 h-3 w-3 rounded-full border-2 ${
                    node.active
                      ? "border-blue-500 bg-blue-500 ring-4 ring-white dark:ring-slate-900"
                      : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                  }`}
                />
                <div
                  className={`text-sm font-medium ${
                    node.active
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-slate-900 dark:text-slate-100"
                  }`}>
                  {node.label}
                </div>
                {node.link ? (
                  <a
                    href={node.link.href}
                    className="mt-0.5 flex items-center gap-1 text-[11px] text-blue-600 hover:underline dark:text-blue-400">
                    {node.link.label}
                  </a>
                ) : node.detail ? (
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {node.detail}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
