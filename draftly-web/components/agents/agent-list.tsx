"use client";

import { ExternalLink } from "lucide-react";
import type { Agent } from "./data";

export function AgentList({
  agents,
  selectedId,
  onSelect,
}: {
  agents: Agent[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-[2fr_1fr_3fr_2fr_auto] gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
        <div>Agent</div>
        <div>Status</div>
        <div>Current Activity</div>
        <div>Performance</div>
        <div className="w-8" />
      </div>

      <div className="flex-1 overflow-y-auto">
        {agents.map((agent) => {
          const Icon = agent.icon;
          const selected = selectedId === agent.id;
          const statusStyles: Record<string, { badge: string; dot: string }> = {
            idle: { badge: "text-slate-600 dark:text-slate-400", dot: "bg-slate-400" },
            running: { badge: "text-sky-600 dark:text-sky-400", dot: "bg-sky-500" },
            waiting: { badge: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500" },
            degraded: { badge: "text-red-600 dark:text-red-400", dot: "bg-red-500" },
            disabled: { badge: "text-slate-400", dot: "bg-slate-300" },
          };
          const s = statusStyles[agent.status] ?? statusStyles.idle;
          const running = agent.status === "running";
          const waiting = agent.status === "waiting";

          return (
            <button
              key={agent.id}
              onClick={() => onSelect(agent.id)}
              className={`group grid w-full grid-cols-[2fr_1fr_3fr_2fr_auto] items-center gap-4 border-b border-slate-100 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${
                selected
                  ? "bg-slate-50 ring-1 ring-inset ring-blue-500 dark:bg-slate-800/50"
                  : ""
              }`}>
              {/* Agent */}
              <div className="flex min-w-0 items-center gap-3">
                {selected && (
                  <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-blue-500" />
                )}
                <div
                  className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded border ${
                    selected
                      ? "border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950"
                      : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                  }`}>
                  <Icon
                    className={`h-4 w-4 ${selected ? "text-blue-600 dark:text-blue-400" : "text-slate-600 dark:text-slate-400"}`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {agent.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {agent.description.split(".")[0]}
                  </div>
                </div>
              </div>

              {/* Status */}
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium ${s.badge}`}>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${s.dot} ${running || waiting ? "animate-pulse" : ""}`}
                  />
                  {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                </span>
              </div>

              {/* Activity */}
              <div className="min-w-0 truncate text-sm text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {agent.activity}
                </span>
                <br />
                <span className="text-[11px] text-slate-500">
                  {agent.activitySub}
                </span>
              </div>

              {/* Performance */}
              <div className="min-w-0">
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${agent.performanceColor} ${agent.performancePercent === 100 ? "w-full" : `w-[${agent.performancePercent}%]`}`}
                    style={{ width: `${agent.performancePercent || 0}%` }}
                  />
                </div>
                <div className="mt-1 text-right text-[11px] text-slate-500">
                  {agent.performance}
                </div>
              </div>

              {/* Action */}
              <div className="flex h-8 w-8 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300">
                <ExternalLink className="h-4 w-4" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
