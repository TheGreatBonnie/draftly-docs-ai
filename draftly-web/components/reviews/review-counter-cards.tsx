"use client";

import { reviewStats } from "./data";

const cards = [
  { label: "Pending", value: reviewStats.pending, color: "text-slate-900 dark:text-slate-100", border: "border-slate-200 dark:border-slate-800", bg: "" },
  { label: "In Review", value: reviewStats.inReview, color: "text-sky-600 dark:text-sky-400", border: "border-sky-300 dark:border-sky-700", bg: "bg-sky-50 dark:bg-sky-950/30" },
  { label: "Changes Req", value: reviewStats.changesRequired, color: "text-amber-600 dark:text-amber-400", border: "border-amber-300 dark:border-amber-700", bg: "bg-amber-50 dark:bg-amber-950/30" },
];

export function ReviewCounterCards() {
  return (
    <div className="grid grid-cols-3 gap-1">
      {cards.map((c) => (
        <div
          key={c.label}
          className={`flex flex-col items-center justify-center rounded border p-3 ${c.border} ${c.bg} bg-white dark:bg-slate-900`}>
          <span className={`text-2xl font-semibold ${c.color}`}>{c.value}</span>
          <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {c.label}
          </span>
        </div>
      ))}
    </div>
  );
}
