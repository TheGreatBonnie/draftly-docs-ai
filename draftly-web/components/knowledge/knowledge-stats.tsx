"use client";

import { knowledgeStats } from "./data";

const cards = [
  { label: "Total Items", value: knowledgeStats.total, borderLeft: "" },
  { label: "Verified", value: knowledgeStats.verified, borderLeft: "border-l-4 border-l-emerald-500" },
  { label: "Verification Required", value: knowledgeStats.needsVerification, borderLeft: "border-l-4 border-l-amber-500" },
  { label: "Stale", value: knowledgeStats.stale, borderLeft: "border-l-4 border-l-slate-300 dark:border-l-slate-600" },
];

export function KnowledgeStats() {
  return (
    <div className="mb-6 grid grid-cols-4 gap-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className={`flex flex-col justify-center rounded border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${c.borderLeft}`}>
          <span className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            {c.label}
          </span>
          <span className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {c.value}
          </span>
        </div>
      ))}
    </div>
  );
}
