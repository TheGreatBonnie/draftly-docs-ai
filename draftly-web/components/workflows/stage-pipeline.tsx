import { CheckCircle, Circle, XCircle } from "lucide-react";
import { type StageStatus } from "./data";

function StageIcon({ status }: { status: StageStatus }) {
  switch (status) {
    case "done":
      return <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />;
    case "running":
      return (
        <span className="relative flex h-2 w-2 items-center justify-center">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-600" />
        </span>
      );
    case "waiting":
      return (
        <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
      );
    case "failed":
      return <XCircle className="h-3.5 w-3.5 text-red-500" />;
    case "queued":
      return <Circle className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" />;
  }
}

export function StagePipeline({ stages }: { stages: StageStatus[] }) {
  return (
    <div className="flex items-center gap-1.5">
      {stages.map((status, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <StageIcon status={status} />
          {i < stages.length - 1 && (
            <div className="h-px w-3 bg-slate-200 dark:bg-slate-700" />
          )}
        </div>
      ))}
    </div>
  );
}
