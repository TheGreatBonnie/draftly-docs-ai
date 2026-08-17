import {
  type WorkflowRow,
  type WorkflowStatus,
  triggerIcons,
} from "./data";
import { StagePipeline } from "./stage-pipeline";
import { FileText } from "lucide-react";
import Link from "next/link";

const statusConfig: Record<
  WorkflowStatus,
  { label: string; className: string; dotClassName: string }
> = {
  running: {
    label: "Running",
    className: "text-blue-600 dark:text-blue-400",
    dotClassName: "bg-blue-600",
  },
  waiting: {
    label: "Review",
    className:
      "text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/30",
    dotClassName: "bg-amber-500",
  },
  failed: {
    label: "Failed",
    className: "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/30",
    dotClassName: "bg-red-500",
  },
  queued: {
    label: "Queued",
    className: "text-slate-500 dark:text-slate-400",
    dotClassName: "bg-slate-400",
  },
  completed: {
    label: "Completed",
    className: "text-emerald-600 dark:text-emerald-400",
    dotClassName: "bg-emerald-500",
  },
};

const stageColorMap: Record<string, string> = {
  blue: "text-blue-600 dark:text-blue-400",
  amber: "text-amber-600 dark:text-amber-400",
  red: "text-red-600 dark:text-red-400",
  slate: "text-slate-500 dark:text-slate-400",
};

export function WorkflowTable({ rows }: { rows: WorkflowRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <th className="w-[25%] px-4 py-3">Run / Target Document</th>
            <th className="w-[15%] px-4 py-3">Trigger</th>
            <th className="w-[25%] px-4 py-3">Workflow Stage</th>
            <th className="w-[15%] px-4 py-3">Status / Time</th>
            <th className="w-[10%] px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="text-sm">
          {rows.map((row) => (
            <WorkflowRow key={row.id} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WorkflowRow({ row }: { row: WorkflowRow }) {
  const TriggerIcon = triggerIcons[row.triggerIcon];
  const status = statusConfig[row.status];

  return (
    <tr className="group border-b border-slate-100 transition-colors hover:bg-slate-50/50 dark:border-slate-800 dark:hover:bg-slate-800/30">
      <td className="px-4 py-3">
        <div className="flex flex-col gap-1">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {row.title}
          </span>
          <span className="flex items-center gap-1 text-xs text-slate-500">
            <FileText className="h-3.5 w-3.5" />
            {row.targetDoc}
          </span>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <TriggerIcon className="h-4 w-4 text-slate-400" />
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
            {row.triggerLabel}
          </span>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Current:</span>
            <span
              className={`font-medium ${stageColorMap[row.currentStageColor]}`}>
              {row.currentStage}
            </span>
          </div>
          <StagePipeline stages={row.stages} />
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col gap-1">
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium ${status.className}`}>
            {(row.status === "running" || row.status === "waiting") && (
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${status.dotClassName}`}
              />
            )}
            {status.label}
          </span>
          <span className="font-mono text-xs text-slate-400">{row.time}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        {row.status === "waiting" ? (
          <Link
            href={`/workflows/${row.id}`}
            className="inline-block rounded border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50">
            Review
          </Link>
        ) : (
          <Link
            href={`/workflows/${row.id}`}
            className="text-sm font-medium text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:text-slate-700 dark:hover:text-slate-200">
            Open
          </Link>
        )}
      </td>
    </tr>
  );
}
