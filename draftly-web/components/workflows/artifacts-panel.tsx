import { useState } from "react";
import { diffLines } from "./detail-data";

const tabs = [
  { label: "Draft Updates", subtitle: "(Authentication Guide)" },
  { label: "Execution Plan", subtitle: "" },
  { label: "Research Report", subtitle: "", live: true },
];

export function ArtifactsPanel() {
  const [activeTab, setActiveTab] = useState(0);

  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Artifacts & Changes
        </h2>
      </div>

      <div className="flex gap-4 border-b border-slate-200 bg-slate-50/30 px-4 pt-2 dark:border-slate-800">
        {tabs.map((tab, i) => (
          <button
            key={tab.label}
            onClick={() => setActiveTab(i)}
            className={`flex items-center gap-1.5 border-b-2 pb-2 text-sm transition-colors ${
              activeTab === i
                ? "border-blue-600 font-medium text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}>
            {tab.label}
            {tab.subtitle && (
              <span className="text-slate-400">{tab.subtitle}</span>
            )}
            {tab.live && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-blue-500" />
            )}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto bg-slate-50 p-4 font-mono text-xs leading-relaxed dark:bg-slate-950">
        {diffLines.map((line, i) => {
          let className = "text-slate-700 dark:text-slate-300";
          if (line.type === "header")
            className = "text-slate-400 opacity-70";
          else if (line.type === "removed")
            className = "border-l-2 border-red-500 bg-red-50 pl-2 text-red-700 dark:bg-red-950/20 dark:text-red-400";
          else if (line.type === "added")
            className =
              "border-l-2 border-emerald-500 bg-emerald-50 pl-2 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400";

          return (
            <div key={i} className={className}>
              {line.text}
            </div>
          );
        })}
      </div>
    </section>
  );
}
