"use client";

import { Search, FileText, ChevronRight, Plus, Volume2 } from "lucide-react";
import { slackData } from "./connection-detail-data";

export function SlackDetailContent() {
  const d = slackData;

  return (
    <>
      {/* Stats banner */}
      <div className="mb-6 grid grid-cols-1 gap-1 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">Monitored Channels</span>
          <span className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{d.stats.channels}</span>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">Events Today</span>
          <span className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{d.stats.eventsToday}</span>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <span className="mb-1 block text-xs uppercase tracking-wider text-slate-500">Last Event</span>
          <span className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {d.stats.lastEvent}
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left column: Health + Agents */}
        <div className="flex flex-col gap-4">
          {/* Health */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Connection Health</h2>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between border-b border-slate-100 py-1 dark:border-slate-800">
                <span className="text-sm text-slate-500">Status</span>
                <span className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-xs text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {d.health.status}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-1 dark:border-slate-800">
                <span className="text-sm text-slate-500">Auth Method</span>
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{d.health.authMethod}</span>
              </div>
              <div className="flex items-start justify-between py-1">
                <span className="mt-0.5 text-sm text-slate-500">Scopes</span>
                <div className="flex flex-col items-end gap-1">
                  {d.health.scopes.map((s) => (
                    <span key={s} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Agent access */}
          <div className="flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Agent Access</h2>
            </div>
            <div className="p-4">
              <p className="mb-3 text-sm text-slate-500">Agents with permission to read signals from this integration.</p>
              <div className="flex flex-col gap-1">
                {d.agents.map((a) => {
                  const Icon = a.icon === "search" ? Search : FileText;
                  const bgColor = a.color === "blue" ? "bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-400" : "bg-cyan-100 text-cyan-600 dark:bg-cyan-900 dark:text-cyan-400";
                  return (
                    <div key={a.name} className="flex cursor-pointer items-center gap-3 rounded border border-slate-200 p-2 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                      <div className={`flex h-8 w-8 items-center justify-center rounded ${bgColor}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{a.name}</p>
                        <p className="text-[11px] text-slate-500">{a.description}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </div>
                  );
                })}
              </div>
              <button className="mt-3 flex w-full items-center justify-center gap-2 rounded border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300">
                <Plus className="h-4 w-4" /> Grant Access
              </button>
            </div>
          </div>
        </div>

        {/* Right column: Channels + Event stream */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          {/* Channels table */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Monitored Channels</h2>
              <button className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Manage</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                    <th className="px-4 py-2 text-xs font-medium text-slate-500">Channel</th>
                    <th className="px-4 py-2 text-xs font-medium text-slate-500">Status</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-slate-500">Event Count</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-slate-500">Last Signal</th>
                  </tr>
                </thead>
                <tbody>
                  {d.channels.map((ch, i) => {
                    const isMuted = ch.status === "muted";
                    return (
                      <tr
                        key={ch.name}
                        className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${i < d.channels.length - 1 ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
                        <td className="px-4 py-3">
                          <span className={`font-mono text-xs ${isMuted ? "text-slate-400" : "text-slate-900 dark:text-slate-100"}`}>
                            {ch.name}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {isMuted ? (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800">
                              <Volume2 className="h-3 w-3" /> Muted
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
                            </span>
                          )}
                        </td>
                        <td className={`px-4 py-3 text-right font-mono text-xs ${isMuted ? "text-slate-400" : "text-slate-500"}`}>
                          {ch.events.toLocaleString()}
                        </td>
                        <td className={`px-4 py-3 text-right text-sm ${isMuted ? "text-slate-400" : "text-slate-500"}`}>{ch.lastSignal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Event stream */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Event Stream</h2>
              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Live
              </span>
            </div>
            <div className="flex-1 overflow-y-auto bg-[#1e1e1e] p-4 font-mono text-xs text-[#d4d4d4]">
              {d.eventStream.map((e, i) => {
                const tagColor =
                  e.tag === "[SIGNAL]"
                    ? "text-[#569cd6]"
                    : e.tag === "[HEARTBEAT]"
                      ? "text-[#4ec9b0]"
                      : "text-[#c586c0]";
                return (
                  <div key={i} className="flex gap-3 border-b border-[#333] py-1 last:border-0 hover:bg-[#2a2a2a]">
                    <span className="w-24 shrink-0 text-[#858585]">{e.time}</span>
                    <span className={`w-20 shrink-0 ${tagColor}`}>{e.tag}</span>
                    <span className="w-24 shrink-0 text-[#ce9178]">{e.channel}</span>
                    <span className="flex-1 break-words">{e.message}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
