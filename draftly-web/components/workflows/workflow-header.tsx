import { ArrowLeft, GitMerge, Pause, XCircle } from "lucide-react";
import Link from "next/link";

export function WorkflowHeader() {
  return (
    <section className="flex flex-col gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
      <Link
        href="/workflows"
        className="flex w-fit items-center gap-2 text-sm text-slate-500 transition-colors hover:text-blue-600">
        <ArrowLeft className="h-4 w-4" />
        Back to Workflows
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            OAuth Documentation Update
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-600" />
            Running
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <GitMerge className="h-4 w-4" />
            Trigger: GitHub PR #482
          </span>
          <button className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
            <Pause className="h-4 w-4" />
            Pause
          </button>
          <button className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700 transition-colors hover:bg-red-100 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/50">
            <XCircle className="h-4 w-4" />
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
