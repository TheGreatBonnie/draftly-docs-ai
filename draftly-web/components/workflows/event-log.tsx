import { Filter, Terminal } from "lucide-react";
import { logEntries, type LogEntry } from "./detail-data";

const colorMap: Record<string, string> = {
  default: "text-slate-700 dark:text-slate-300",
  info: "text-cyan-600 dark:text-cyan-400",
  success: "text-emerald-600 dark:text-emerald-400",
  primary: "text-blue-600 animate-pulse dark:text-blue-400",
};

export function EventLog() {
  return (
    <section className="flex min-h-[400px] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Event Log
        </h2>
        <div className="flex gap-2">
          <button className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Filter className="h-4 w-4" />
          </button>
          <button className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Terminal className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-3 font-mono text-[11px]">
          {logEntries.map((entry, i) => (
            <LogLine key={i} entry={entry} />
          ))}
        </div>
      </div>
    </section>
  );
}

function LogLine({ entry }: { entry: LogEntry }) {
  return (
    <div className="flex gap-3">
      <span className="w-16 shrink-0 text-slate-400">{entry.time}</span>
      <span className={colorMap[entry.color ?? "default"]}>{entry.message}</span>
    </div>
  );
}
