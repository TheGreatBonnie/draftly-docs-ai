"use client";

import {
  CheckCircle,
  AlertTriangle,
  ClipboardCheck,
  Code,
  ExternalLink,
  FileCode,
  MessageSquare,
  FileText,
} from "lucide-react";
import type { ReviewDetail } from "./review-detail-data";

const statusIcon: Record<string, typeof CheckCircle> = {
  approved: CheckCircle,
  "changes-requested": AlertTriangle,
  "in-review": ClipboardCheck,
  pending: ClipboardCheck,
};

const statusColor: Record<string, string> = {
  approved: "text-emerald-500",
  "changes-requested": "text-red-500",
  "in-review": "text-sky-500",
  pending: "text-slate-400",
};

const sourceIconMap: Record<string, typeof FileCode> = {
  api: FileCode,
  forum: MessageSquare,
  description: FileText,
};

const sourceIconColor: Record<string, string> = {
  "text-blue-600": "text-blue-600",
  "text-pink-500": "text-pink-500",
};

export function ReviewDetailSidebar({ review }: { review: ReviewDetail }) {
  const StatusIcon = statusIcon[review.status] ?? ClipboardCheck;
  const isReady = review.scorePercent >= 90;

  return (
    <aside className="flex w-80 flex-shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Readiness Indicator */}
      <section className="mb-6">
        <div
          className={`flex items-start gap-3 rounded-lg p-4 ${
            isReady
              ? "border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950"
              : "border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950"
          }`}>
          {isReady ? (
            <CheckCircle className="h-6 w-6 text-emerald-500" />
          ) : (
            <AlertTriangle className="h-6 w-6 text-amber-500" />
          )}
          <div>
            <h3
              className={`mb-0.5 text-sm font-bold ${
                isReady
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-amber-700 dark:text-amber-300"
              }`}>
              {isReady ? "Publication Ready" : "Needs Attention"}
            </h3>
            <p
              className={`text-[11px] ${
                isReady
                  ? "text-emerald-600/80 dark:text-emerald-400/80"
                  : "text-amber-600/80 dark:text-amber-400/80"
              }`}>
              {isReady
                ? "All automated evaluation gates passed successfully."
                : "Some evaluation gates did not pass. Review metrics below."}
            </p>
          </div>
        </div>
      </section>

      {/* DeepEval Metrics */}
      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            DeepEval Metrics
          </h3>
          <span className="text-[11px] text-slate-500">
            Score: {review.scorePercent}%
          </span>
        </div>
        <div className="space-y-3">
          {review.qualityMetrics.map((m) => (
            <div
              key={m.label}
              className="rounded-lg border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-800/50">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                  <ClipboardCheck className="h-4 w-4 text-blue-600" />
                  {m.label}
                </div>
                <span className="font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {m.value}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full ${m.color}`}
                  style={{ width: `${m.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Reviewer Checklist */}
      <section className="mb-6">
        <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Reviewer Checklist
        </h3>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-800/50">
          <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            {review.checklist.map((item, i) => (
              <li key={i} className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600"
                />
                <label className="cursor-pointer select-none">{item}</label>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Trigger */}
      <section className="mb-6">
        <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Trigger
        </h3>
        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <Code className="h-4 w-4 text-slate-500" />
              <span className="text-[14px] font-medium text-slate-900 dark:text-slate-100">
                {review.sourceLabel}
              </span>
            </div>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-sm leading-tight text-slate-500">
            {review.description}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-[11px] text-slate-500">
              Merged {review.requestedAt}
            </span>
          </div>
        </div>
      </section>

      {/* Sources Utilized */}
      <section className="mb-6">
        <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Sources Utilized
        </h3>
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-800/50">
          {review.sources.map((source, i) => {
            const Icon = sourceIconMap[source.icon] ?? FileCode;
            const iconColor = sourceIconColor[source.iconColor] ?? "text-slate-500";
            return (
              <a
                key={i}
                href="#"
                className={`flex items-center gap-3 p-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 ${
                  i < review.sources.length - 1
                    ? "border-b border-slate-200 dark:border-slate-700"
                    : ""
                }`}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-slate-700">
                  <Icon className={`h-4 w-4 ${iconColor}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100">
                    {source.label}
                  </div>
                  <div className="text-[11px] text-slate-500">{source.meta}</div>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Workflow Provenance */}
      <section className="mb-6">
        <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Workflow Provenance
        </h3>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-slate-800 dark:bg-slate-800/50">
          <div className="relative space-y-6 border-l-2 border-slate-200 pl-6 dark:border-slate-700">
            {review.provenance.map((step, i) => (
              <div key={i} className="relative">
                <div className="absolute -left-[31px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-blue-600 bg-white dark:bg-slate-900">
                  <div className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {step.label}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {step.detail}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </aside>
  );
}
