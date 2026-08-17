import { stageNodes, type StageNode, type StageNodeStatus } from "./detail-data";
import { ZoomIn } from "lucide-react";

function StageNodeIcon({ node }: { node: StageNode }) {
  const config: Record<
    StageNodeStatus,
    { outer: string; icon: string; label: string; opacity: string }
  > = {
    complete: {
      outer: "border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400",
      icon: "text-emerald-600 dark:text-emerald-400",
      label: "",
      opacity: "",
    },
    running: {
      outer: "border-blue-500 bg-blue-600 text-white shadow-[0_0_0_4px_rgba(37,99,235,0.2)]",
      icon: "text-white",
      label: "font-bold text-blue-600 dark:text-blue-400",
      opacity: "",
    },
    queued: {
      outer: "border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500",
      icon: "",
      label: "text-slate-400 dark:text-slate-500",
      opacity: "opacity-50",
    },
    waiting: {
      outer: "border-amber-300 bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400",
      icon: "",
      label: "text-slate-400 dark:text-slate-500",
      opacity: "opacity-50",
    },
  };

  const c = config[node.status];

  const Icon = node.icon;

  return (
    <div className={`flex flex-col items-center gap-2 ${c.opacity}`}>
      <div
        className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 ${
          node.status === "running" ? "h-12 w-12" : ""
        } ${c.outer}`}>
        <Icon
          className={`h-5 w-5 ${c.icon} ${
            node.status === "running" ? "animate-spin" : ""
          }`}
        />
      </div>
      <span className={`font-mono text-xs ${c.label}`}>{node.name}</span>
    </div>
  );
}

export function ExecutionGraph() {
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Execution Lifecycle
        </h2>
        <button className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center overflow-x-auto p-6">
        {stageNodes.map((node, i) => (
          <div key={node.name} className="flex items-center">
            <StageNodeIcon node={node} />
            {i < stageNodes.length - 1 && (
              <div
                className={`mx-1 h-0.5 w-12 ${
                  node.status === "complete"
                    ? "bg-emerald-500"
                    : "bg-slate-200 dark:bg-slate-700"
                }`}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
