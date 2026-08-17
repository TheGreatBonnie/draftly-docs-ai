"use client";

import { Copy, Minus, Plus } from "lucide-react";
import type { ReviewDetail } from "./review-detail-data";

export function ReviewDetailContent({ review }: { review: ReviewDetail }) {
  const added = review.diff.filter((l) => l.type === "add").length;
  const removed = review.diff.filter((l) => l.type === "remove").length;

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-white p-5 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Document Changes
        </h3>
        <div className="flex items-center gap-2">
          <span className="rounded border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {review.documentVersion} &middot; {review.category}
          </span>
          <button className="rounded border border-transparent p-1 text-slate-500 transition-all hover:border-slate-200 hover:bg-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800">
            <Copy className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Diff Viewer Pane */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-[#FAFAFA] shadow-[inset_0_1px_4px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-950">
        {/* Diff Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-2.5 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-red-600">
              <Minus className="h-3.5 w-3.5" />
              {removed} removed
            </span>
            <span className="flex items-center gap-1 text-emerald-600">
              <Plus className="h-3.5 w-3.5" />
              {added} added
            </span>
          </div>
          <div>Viewing: Split</div>
        </div>

        {/* Diff Content */}
        <div className="flex-1 overflow-auto py-4 font-mono text-[13px] leading-relaxed text-[#24292e] dark:text-slate-300">
          {review.diff.map((line, i) => {
            const isAdd = line.type === "add";
            const isRemove = line.type === "remove";
            const isContext = line.type === "context";

            let rowClass = "hover:bg-slate-50 dark:hover:bg-slate-800/50";
            let lineNumClass = "text-slate-400 border-r border-slate-200 dark:border-slate-700";
            let prefix = " ";

            if (isAdd) {
              rowClass =
                "bg-emerald-50 dark:bg-emerald-950/20 border-y border-emerald-200/50 dark:border-emerald-800/30";
              lineNumClass =
                "text-emerald-500/60 border-r border-emerald-200 dark:border-emerald-800/40";
              prefix = "+";
            } else if (isRemove) {
              rowClass =
                "bg-red-50 dark:bg-red-950/20 border-y border-red-200/50 dark:border-red-800/30";
              lineNumClass =
                "text-red-500/60 border-r border-red-200 dark:border-red-800/40";
              prefix = "-";
            }

            return (
              <div
                key={i}
                className={`grid grid-cols-[40px_1fr] gap-2 px-2 ${rowClass} ${
                  (isAdd || isRemove) && i === 0 ? "mt-2" : ""
                } ${(isAdd || isRemove) && i === review.diff.length - 1 ? "mb-2" : ""}`}>
                <div
                  className={`select-none text-right pr-2 text-[12px] ${lineNumClass}`}>
                  {line.line}
                </div>
                <div className="whitespace-pre pl-4">
                  {isAdd || isRemove ? (
                    <span
                      className={
                        isAdd ? "text-emerald-600" : "text-red-600"
                      }>
                      {prefix}{" "}
                    </span>
                  ) : null}
                  {line.content}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
