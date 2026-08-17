"use client";

import {
  AlertTriangle,
  CheckCircle,
  CircleAlert,
  List,
  Loader2,
} from "lucide-react";
import type { EvalStat } from "./data";

const variantStyles: Record<string, string> = {
  default:
    "bg-slate-100 border-slate-200 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200",
  success:
    "bg-white border-slate-200 text-emerald-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400",
  warning:
    "bg-white border-slate-200 text-amber-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400",
  danger:
    "bg-white border-slate-200 text-red-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-red-400",
  info: "bg-white border-slate-200 text-cyan-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-cyan-400",
};

const variantIcons: Record<string, typeof List> = {
  default: List,
  success: CheckCircle,
  warning: AlertTriangle,
  danger: CircleAlert,
  info: Loader2,
};

export function EvalFilters({ stats }: { stats: EvalStat[] }) {
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      {stats.map((stat) => {
        const Icon = variantIcons[stat.variant];
        return (
          <button
            key={stat.label}
            className={`flex items-center rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${variantStyles[stat.variant]} ${stat.variant === "info" ? "[&_svg]:animate-spin" : ""}`}>
            <Icon className="mr-1.5 h-3.5 w-3.5" />
            <span className="mr-1.5 font-semibold">{stat.count}</span>
            {stat.label}
          </button>
        );
      })}
    </div>
  );
}
