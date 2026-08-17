import { statusTabs } from "./data";

export function WorkflowStatusTabs({
  activeTab,
  onTabChange,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
}) {
  const toneMap: Record<string, string> = {
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    green:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  };

  return (
    <div className="flex gap-3 overflow-x-auto border-b border-slate-200 pb-2 scrollbar-hide dark:border-slate-800">
      {statusTabs.map((tab) => {
        const isActive = activeTab === tab.label;
        return (
          <button
            key={tab.label}
            onClick={() => onTabChange(tab.label)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
              isActive
                ? "border-blue-600 text-slate-900 dark:text-slate-100"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}>
            {tab.label}
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${toneMap[tab.color]}`}>
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
