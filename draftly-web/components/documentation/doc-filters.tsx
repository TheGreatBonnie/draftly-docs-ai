"use client";

export function DocFilters({
  activeFilter,
  onFilterChange,
}: {
  activeFilter: string;
  onFilterChange: (filter: string) => void;
}) {
  const filters = [
    { label: "All Documents", count: 127, color: "bg-slate-400" },
    { label: "Current", count: 114, color: "bg-emerald-500" },
    { label: "Needs Verification", count: 8, color: "bg-amber-500" },
    { label: "Stale", count: 5, color: "bg-slate-300" },
    { label: "Needs Review", count: 3, color: "bg-red-500" },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((f) => {
        const isActive = activeFilter === f.label;
        return (
          <button
            key={f.label}
            onClick={() => onFilterChange(f.label)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
              isActive
                ? "border-slate-300 bg-white font-medium text-slate-900 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}>
            <span className={`h-2 w-2 rounded-full ${f.color}`} />
            {f.label}
            <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">
              {f.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
