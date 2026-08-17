import { GitBranch } from "lucide-react";
import { workflows } from "./data";
import { Panel } from "./shared";

export function ActiveWorkflows() {
  return (
    <Panel title="Active Workflows" action="View all workflows">
      <div className="space-y-5">
        {workflows.map((workflow) => (
          <div
            key={workflow.title}
            className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-4">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
              <GitBranch className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {workflow.title}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {workflow.source}
                  </div>
                </div>
                <div className="font-mono text-xs font-medium">
                  {workflow.progress}%
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-1.5 rounded-full bg-blue-500"
                  style={{ width: `${workflow.progress}%` }}
                />
              </div>
            </div>

            <Meta label="Current step" value={workflow.step} />
            <Meta label="Agent" value={workflow.agent} dot />
            <Meta label="Time left" value={workflow.time} mono />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Meta({
  label,
  value,
  dot,
  mono,
}: {
  label: string;
  value: string;
  dot?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="w-full flex-shrink-0 text-xs xl:w-36">
      <div className="mb-0.5 text-slate-400">{label}</div>
      <div className={`truncate font-medium ${mono ? "font-mono" : ""}`}>
        {dot && (
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-blue-500" />
        )}
        {value}
      </div>
    </div>
  );
}
