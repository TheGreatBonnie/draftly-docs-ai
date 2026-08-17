"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle,
  CircleAlert,
  FileText,
  GitBranch,
  OctagonAlert,
} from "lucide-react";
import type { EvalItem, EvalStatus } from "./data";

const statusBadge: Record<
  EvalStatus,
  { badge: string; icon: typeof CheckCircle }
> = {
  passed: {
    badge:
      "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
    icon: CheckCircle,
  },
  warning: {
    badge:
      "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
    icon: AlertTriangle,
  },
  failed: {
    badge:
      "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800",
    icon: CircleAlert,
  },
  running: {
    badge:
      "bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800",
    icon: AlertTriangle,
  },
};

function DimensionBar({ name, value, variant }: { name: string; value: number; variant: string }) {
  const color =
    variant === "danger"
      ? "text-red-600 dark:text-red-400"
      : variant === "warning"
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400";

  if (variant === "danger") {
    return (
      <div className="flex items-center justify-between rounded border border-red-200 bg-red-50 p-1 font-mono text-xs dark:border-red-800 dark:bg-red-950">
        <span className="flex items-center font-medium text-red-600 dark:text-red-400">
          <OctagonAlert className="mr-1 h-3.5 w-3.5" />
          {name}
        </span>
        <span className="font-bold text-red-600 dark:text-red-400">{value}%</span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between font-mono text-xs">
      <span className="text-slate-500">{name}</span>
      <span className={`font-medium ${color}`}>{value}%</span>
    </div>
  );
}

function EvalRow({ item }: { item: EvalItem }) {
  const s = statusBadge[item.status];
  const StatusIcon = s.icon;

  return (
    <Link
      href={`/evaluations/${item.slug}`}
      className="grid grid-cols-12 items-start gap-4 border-b border-slate-200 px-5 py-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
      {/* Run / Target */}
      <div className="col-span-4">
        <div className="mb-1 flex items-center text-sm font-semibold text-slate-900 dark:text-slate-100">
          {item.title}
        </div>
        <div className="flex items-center text-xs text-slate-500">
          <FileText className="mr-1 h-3.5 w-3.5" />
          {item.target}
        </div>
        <div className="mt-2 font-mono text-[11px] text-slate-400">
          {item.runId} &middot; {item.time}
        </div>
      </div>

      {/* Status */}
      <div className="col-span-2">
        <span
          className={`inline-flex items-center rounded px-2 py-1 font-mono text-xs font-medium ${s.badge}`}>
          <StatusIcon className="mr-1 h-3 w-3" />
          {item.statusLabel}
        </span>
      </div>

      {/* Dimensions */}
      <div className="col-span-4 flex flex-col gap-1.5">
        {item.status === "failed" ? (
          <>
            {item.dimensions.map((d, i) => (
              <DimensionBar key={i} {...d} />
            ))}
            <p className="mt-1 text-xs text-slate-500">
              Reason: {item.failureReason}
            </p>
          </>
        ) : (
          item.dimensions.map((d, i) => <DimensionBar key={i} {...d} />)
        )}
      </div>

      {/* Actions */}
      <div className="col-span-2 flex flex-col items-end gap-2">
        {item.status === "failed" ? (
          <button className="flex items-center rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950">
            Inspect Failure
          </button>
        ) : (
          <button className="flex items-center text-xs text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400">
            {item.status === "passed" ? "View Details" : "Open Evaluation"}
            <ArrowRight className="ml-1 h-4 w-4" />
          </button>
        )}
        {item.workflowLink && (
          <a
            href="#"
            className="flex items-center text-[11px] text-slate-500 underline hover:text-slate-700 dark:hover:text-slate-300">
            <GitBranch className="mr-1 h-3 w-3" />
            {item.workflowLink}
          </a>
        )}
      </div>
    </Link>
  );
}

export function EvalList({ items }: { items: EvalItem[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      {/* Header */}
      <div className="grid grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 font-mono text-xs uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800">
        <div className="col-span-4">Evaluation Run / Target</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-4">Dimensions</div>
        <div className="col-span-2 text-right">Actions</div>
      </div>

      {/* Rows */}
      {items.map((item) => (
        <EvalRow key={item.id} item={item} />
      ))}
    </div>
  );
}
