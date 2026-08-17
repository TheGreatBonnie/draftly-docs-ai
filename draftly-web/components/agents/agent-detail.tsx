"use client";

import {
  CheckCircle2,
  Loader2,
  MoreVertical,
  Pause,
  Workflow,
} from "lucide-react";
import type { Agent } from "./data";

export function AgentDetail({ agent }: { agent: Agent | null }) {
  if (!agent) {
    return (
      <div className="flex h-full w-80 flex-shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
        Select an agent to view details
      </div>
    );
  }

  const Icon = agent.icon;
  const statusColors: Record<string, { dot: string; text: string }> = {
    idle: { dot: "bg-slate-400", text: "text-slate-600 dark:text-slate-400" },
    running: { dot: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" },
    waiting: { dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
    degraded: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
    disabled: { dot: "bg-slate-300", text: "text-slate-400" },
  };
  const sc = statusColors[agent.status] ?? statusColors.idle;
  const running = agent.status === "running";

  return (
    <div className="flex h-full w-80 flex-shrink-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950">
              <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {agent.name}
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${sc.dot} ${running ? "animate-pulse" : ""}`}
                />
                <span className={`text-[11px] font-medium ${sc.text}`}>
                  {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                </span>
              </div>
            </div>
          </div>
          <button className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300">
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          {agent.description}
        </p>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {/* Current Execution */}
        <section>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Current Execution
          </h4>
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <Workflow className="h-3.5 w-3.5 text-blue-500" />
              {agent.activity}
            </div>
            <div className="text-[11px] text-slate-500">{agent.activitySub}</div>
            <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-700">
              {agent.executionSteps.map((step) => (
                <div
                  key={step.label}
                  className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5">
                    {step.status === "complete" && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                    {step.status === "running" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />
                    )}
                    {step.status === "queued" && (
                      <Pause className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" />
                    )}
                    <span
                      className={
                        step.status === "queued"
                          ? "text-slate-400 dark:text-slate-500"
                          : "text-slate-700 dark:text-slate-300"
                      }>
                      {step.label}
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {step.status === "complete" && "Done"}
                    {step.status === "running" && "Running"}
                    {step.status === "queued" && "Queued"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Capabilities
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {agent.capabilities.map((cap) => (
              <span
                key={cap}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {cap}
              </span>
            ))}
          </div>
        </section>

        {/* Tool Access */}
        <section>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tool Access
          </h4>
          <div className="space-y-1">
            {agent.tools.map((tool) => (
              <div
                key={tool.name}
                className={`flex items-center justify-between border-b border-slate-100 py-1.5 text-xs dark:border-slate-800 ${
                  tool.enabled ? "" : "opacity-50"
                }`}>
                <span className="text-slate-700 dark:text-slate-300">
                  {tool.name}
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    tool.enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                  }`}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Recent History */}
        <section>
          <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Recent History
          </h4>
          <ul className="relative space-y-3 pl-6 before:absolute before:inset-y-0 before:left-2 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
            {agent.history.map((h) => (
              <li key={h.label} className="relative">
                <span
                  className={`absolute -left-6 top-1 z-10 h-4 w-4 rounded-full border-2 bg-white dark:bg-slate-900 ${
                    h.result === "success"
                      ? "border-emerald-500"
                      : "border-red-400"
                  }`}
                />
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {h.label}
                </div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    h.result === "failed"
                      ? "text-red-500"
                      : "text-slate-500"
                  }`}>
                  {h.detail}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
