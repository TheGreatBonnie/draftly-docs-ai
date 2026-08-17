"use client";

import { AlertTriangle, Settings, Copy } from "lucide-react";
import { discordData } from "./connection-detail-data";

export function DiscordDetailContent() {
  const d = discordData;

  return (
    <>
      {/* Alert banner */}
      <div className="mb-6 flex items-start rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
        <AlertTriangle className="mr-3 mt-0.5 h-5 w-5 fill-amber-500 text-amber-500" />
        <div>
          <h3 className="mb-1 text-sm font-semibold text-amber-700 dark:text-amber-400">{d.warningTitle}</h3>
          <p
            className="text-sm text-slate-600 dark:text-slate-400"
            dangerouslySetInnerHTML={{ __html: d.warningMessage }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Health + Bot Config */}
        <div className="flex flex-col gap-6">
          {/* Health */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Connection Health</h2>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Status</span>
                <span className="font-mono text-xs text-amber-600 dark:text-amber-400">{d.health.status}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Server</span>
                <span className="text-sm text-slate-900 dark:text-slate-100">{d.health.server}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Last Sync</span>
                <span className="text-sm text-slate-900 dark:text-slate-100">{d.health.lastSync}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Latency</span>
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{d.health.latency}</span>
              </div>
            </div>
          </div>

          {/* Bot config */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Bot Configuration</h2>
              <button className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Edit</button>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Bot Name</label>
                <div className="text-sm text-slate-900 dark:text-slate-100">{d.botConfig.name}</div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Application ID</label>
                <div className="flex items-center">
                  <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {d.botConfig.appId}
                  </code>
                  <button className="ml-2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Token Status</label>
                <div className="flex items-center">
                  <span className="mr-2 h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-sm text-slate-900 dark:text-slate-100">{d.botConfig.tokenStatus}</span>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <label className="mb-2 block text-xs text-slate-500">Active Permissions</label>
                <div className="flex flex-wrap gap-2">
                  {d.botConfig.permissions.map((p) => (
                    <span key={p} className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Channel mapping + Activity */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Channel mapping */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Channel Mapping</h2>
              <button className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Add Mapping
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="pb-2 text-xs font-medium text-slate-500">Channel</th>
                    <th className="pb-2 text-xs font-medium text-slate-500">Internal Route</th>
                    <th className="pb-2 text-xs font-medium text-slate-500">Status</th>
                    <th className="pb-2 text-right text-xs font-medium text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {d.channelMapping.map((ch, i) => {
                    const isError = ch.status === "error";
                    return (
                      <tr
                        key={ch.channel}
                        className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${isError ? "bg-amber-50 dark:bg-amber-950/20" : ""} ${i < d.channelMapping.length - 1 ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
                        <td className="py-3">
                          <div className="flex items-center">
                            <span className={`mr-1.5 font-mono text-sm ${isError ? "text-amber-600" : "text-slate-400"}`}>#</span>
                            <span className={`text-sm font-medium ${isError ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-slate-100"}`}>
                              {ch.channel}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 font-mono text-xs text-slate-500">{ch.route}</td>
                        <td className="py-3">
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                              isError
                                ? "border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
                                : "border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400"
                            }`}>
                            {isError ? "Error" : "Healthy"}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-300">
                            <Settings className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent activity */}
          <div className="flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Activity</h2>
              <button className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                <Settings className="h-3.5 w-3.5" /> Filter
              </button>
            </div>
            <div className="p-4">
              <ul className="flex flex-col gap-4">
                {d.activity.map((a, i) => {
                  const dotColor = a.type === "error" ? "bg-amber-500" : a.type === "success" ? "bg-emerald-500" : "bg-blue-500";
                  return (
                    <li key={i} className="flex items-start">
                      <div className={`mt-1.5 mr-3 h-2 w-2 flex-shrink-0 rounded-full ${dotColor}`} />
                      <div className="flex-1">
                        <p className="text-sm text-slate-900 dark:text-slate-100">
                          <span className="font-medium">{a.message.split(" from ")[0]}</span>
                          {a.message.includes(" from ") && (
                            <>
                              {" from "}
                              <span className="rounded bg-slate-100 px-1 font-mono text-xs dark:bg-slate-800">
                                {a.message.split(" from ")[1]}
                              </span>
                            </>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {a.time} · {a.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
