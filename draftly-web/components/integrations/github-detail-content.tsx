"use client";

import { CheckCircle, GitMerge, Tag, AlertTriangle, Plus, RefreshCw, Pause, Unlink } from "lucide-react";
import { githubData } from "./connection-detail-data";

export function GithubDetailContent() {
  const d = githubData;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left column: Health + Activity */}
        <div className="flex flex-col gap-4">
          {/* Health */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Connection Health</h2>
            </div>
            <div className="flex flex-col gap-3 p-4">
              {d.health.map((h, i) => (
                <div key={h.label} className={`flex items-center justify-between py-1 ${i > 0 ? "border-t border-slate-100 dark:border-slate-800" : ""}`}>
                  <span className="text-sm text-slate-500">{h.label}</span>
                  <span className="flex items-center gap-1 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                    <CheckCircle className="h-3.5 w-3.5" /> Healthy
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Activity */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Daily Activity</h2>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div>
                <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">Events Today</span>
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">{d.activity.eventsToday}</span>
              </div>
              <div>
                <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">Last Event</span>
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{d.activity.lastEvent}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Sources + Events */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          {/* Sources table */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sources (Repositories)</h2>
              <button className="flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Plus className="h-3.5 w-3.5" /> Add Repository
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                    <th className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-slate-500">Repository</th>
                    <th className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-slate-500">Status</th>
                    <th className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-slate-500">Events (Today)</th>
                    <th className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-slate-500">Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  {d.sources.map((s, i) => (
                    <tr
                      key={s.name}
                      className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${i < d.sources.length - 1 ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-900 dark:text-slate-100">{s.name}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400">
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{s.events}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{s.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent events */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Events</h2>
            </div>
            <div className="flex flex-col">
              {d.events.map((e, i) => {
                const Icon = e.type === "merge" ? GitMerge : e.type === "release" ? Tag : AlertTriangle;
                const iconColor = e.type === "merge" ? "text-blue-600 dark:text-blue-400" : e.type === "release" ? "text-cyan-600 dark:text-cyan-400" : "text-amber-600 dark:text-amber-400";
                return (
                  <div
                    key={e.ref}
                    className={`flex items-start gap-4 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30 ${i < d.events.length - 1 ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
                    <span className="w-16 pt-0.5 font-mono text-xs text-slate-400">{e.time}</span>
                    <div className="flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <Icon className={`h-3.5 w-3.5 ${iconColor}`} />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{e.label}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:bg-slate-800">{e.ref}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <span className="text-xs">→</span>
                        <span className="text-sm">{e.workflow}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Workflows */}
      <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Workflows Using This Integration</span>
        </div>
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-3">
          {d.workflows.map((w) => (
            <div key={w.name} className="cursor-pointer rounded border border-slate-200 p-3 transition-colors hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600">
              <h3 className="mb-1 text-sm font-medium text-slate-900 dark:text-slate-100">{w.name}</h3>
              <p className="text-[11px] text-slate-500">{w.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Header action buttons (rendered in shell) */}
      <div className="hidden">
        <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
        <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <Pause className="h-4 w-4" /> Pause
        </button>
        <button className="flex items-center gap-2 rounded border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400">
          <Unlink className="h-4 w-4" /> Disconnect
        </button>
      </div>
    </>
  );
}
