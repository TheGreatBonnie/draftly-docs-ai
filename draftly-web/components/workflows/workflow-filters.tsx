import { Search } from "lucide-react";

export function WorkflowFilters({
  view,
  onViewChange,
}: {
  view: "runs" | "definitions";
  onViewChange: (view: "runs" | "definitions") => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="relative w-80">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className="w-full rounded-md border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-500"
          placeholder="Search workflow runs..."
          type="text"
        />
      </div>
      <div className="flex rounded-md border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
        <button
          onClick={() => onViewChange("runs")}
          className={`rounded px-4 py-1.5 text-sm font-medium transition-colors ${
            view === "runs"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100"
              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}>
          Runs
        </button>
        <button
          onClick={() => onViewChange("definitions")}
          className={`rounded px-4 py-1.5 text-sm font-medium transition-colors ${
            view === "definitions"
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100"
              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          }`}>
          Definitions
        </button>
      </div>
    </div>
  );
}
