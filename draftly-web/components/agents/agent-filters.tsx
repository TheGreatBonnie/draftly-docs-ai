"use client";

export function AgentFilters({
  activeFilter,
  onFilterChange,
}: {
  activeFilter: string;
  onFilterChange: (filter: string) => void;
}) {
  const filters = [
    { label: "Active", count: 7, color: "bg-sky-500" },
    { label: "Running", count: 2, color: "bg-blue-500" },
    { label: "Waiting", count: 1, color: "bg-amber-500" },
    { label: "Degraded", count: 0, color: "bg-red-500" },
    { label: "Disabled", count: 0, color: "bg-slate-300" },
  ];

  return (
    <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
      {filters.map((f) => {
        const isActive = activeFilter === f.label;
        return (
          <button
            key={f.label}
            onClick={() => onFilterChange(f.label)}
            className={`flex items-center gap-2 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              isActive
                ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
                : "bg-slate-50 text-slate-500 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
            }`}>
            <span className={`h-2 w-2 rounded-full ${f.color}`} />
            {f.label}
            <span className={isActive ? "font-semibold" : "opacity-60"}>
              ({f.count})
            </span>
          </button>
        );
      })}
    </div>
  );
}
