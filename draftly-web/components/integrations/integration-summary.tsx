import { stats } from "./data";

export function IntegrationSummary() {
  return (
    <div className="mb-6 flex divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-1 items-center justify-between px-4 py-3">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{stat.label}</span>
          <span className={`font-mono text-sm font-medium ${stat.color ?? "text-slate-900 dark:text-slate-100"}`}>
            {stat.value}
          </span>
        </div>
      ))}
    </div>
  );
}
