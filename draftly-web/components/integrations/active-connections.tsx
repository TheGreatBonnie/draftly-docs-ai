"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { Connection } from "./data";

function StatusBadge({ status }: { status: Connection["status"] }) {
  if (status === "connected") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-medium text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-medium text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
      Needs Attention
    </span>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const isWarning = connection.status === "needs_attention";

  return (
    <Link
      href={`/integrations/${connection.slug}`}
      className={`relative flex items-start justify-between overflow-hidden rounded-lg border bg-white p-5 transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50 ${
        isWarning
          ? "border-amber-300 dark:border-amber-700"
          : "border-slate-200 dark:border-slate-700"
      }`}>
      {isWarning && (
        <div className="absolute bottom-0 left-0 top-0 w-1 bg-amber-500" />
      )}
      <div className={`flex gap-4 ${isWarning ? "ml-2" : ""}`}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {connection.icon}
        </div>
        <div>
          <div className="mb-1 flex items-center gap-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{connection.name}</h4>
            <StatusBadge status={connection.status} />
          </div>
          <p className="mb-2 text-sm text-slate-500">Scope: {connection.scope}</p>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3 font-mono text-xs text-slate-500">
              {connection.stats.map((stat, i) => (
                <span key={stat} className="flex items-center gap-3">
                  {i > 0 && <span>·</span>}
                  <span className={stat.includes("No events") ? "text-amber-600 dark:text-amber-400" : ""}>
                    {stat}
                  </span>
                </span>
              ))}
            </div>
            {connection.warningReason && (
              <p className="mt-1 inline-block rounded border border-amber-200 bg-amber-50 px-2 py-1 text-sm text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                {connection.warningReason}
              </p>
            )}
          </div>
        </div>
      </div>
      <span
        className={`shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
          isWarning
            ? "bg-amber-500 text-white"
            : "border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        }`}>
        {isWarning ? "Resolve" : "Manage"}
      </span>
    </Link>
  );
}

export function ActiveConnections({ connections }: { connections: Connection[] }) {
  return (
    <div className="mb-6">
      <h3 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">Active Connections</h3>
      <div className="flex flex-col gap-1">
        {connections.map((c) => (
          <ConnectionCard key={c.id} connection={c} />
        ))}
      </div>
    </div>
  );
}
