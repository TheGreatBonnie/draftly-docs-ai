import { Bot, Radar, Database } from "lucide-react";
import { sources } from "./detail-data";

export function ActiveExecution() {
  return (
    <section className="relative overflow-hidden rounded-lg border border-blue-200 bg-white shadow-[0_0_0_1px_rgba(0,74,198,0.1)] dark:border-blue-800 dark:bg-slate-900">
      <div className="absolute left-0 top-0 h-1 w-full bg-blue-100 dark:bg-blue-950">
        <div className="h-full w-1/3 animate-pulse bg-blue-500" />
      </div>

      <div className="flex items-center justify-between border-b border-slate-200 bg-blue-50/50 px-4 py-3 dark:border-slate-800 dark:bg-blue-950/10">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300">
          <Bot className="h-5 w-5" />
          Active Agent: Researcher
        </h2>
        <span className="font-mono text-xs text-slate-500">
          Running for 12s
        </span>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <div>
          <span className="mb-1 block text-xs text-slate-500">
            Current Task
          </span>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Investigate OAuth callback changes introduced in PR #482 and
            identify all sections in the Authentication Guide requiring updates.
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <span className="mb-2 flex items-center gap-1 text-xs text-slate-500">
              <Radar className="h-4 w-4" />
              Current Activity
            </span>
            <div className="font-mono text-xs text-blue-600 dark:text-blue-400">
              &gt; Searching project knowledge base...
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <span className="mb-2 flex items-center gap-1 text-xs text-slate-500">
              <Database className="h-4 w-4" />
              Sources Discovered
            </span>
            <div className="flex flex-wrap gap-2">
              {sources.map((src) => (
                <span
                  key={src}
                  className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {src}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
