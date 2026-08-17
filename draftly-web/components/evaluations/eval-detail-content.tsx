"use client";

import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle,
  ChevronRight,
  Code,
  FileText,
  GitBranch,
  Info,
} from "lucide-react";
import type { EvalDetail, DimensionDetail, Iteration } from "./eval-detail-data";

function DimensionCard({ dim }: { dim: DimensionDetail }) {
  const isWarning = dim.variant === "warning";
  const barColor = isWarning
    ? "bg-amber-500 dark:bg-amber-400"
    : "bg-emerald-500 dark:bg-emerald-400";
  const textColor = isWarning
    ? "text-amber-600 dark:text-amber-400"
    : "text-emerald-600 dark:text-emerald-400";
  const Icon = isWarning ? AlertTriangle : CheckCircle;

  return (
    <div
      className={`rounded-lg border p-4 ${
        isWarning
          ? "border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/50"
          : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
      } ${dim.name === "Consistency" || dim.name === "Grounding" ? "col-span-2" : ""}`}>
      <div className="mb-4 flex items-start justify-between">
        <h3
          className={`flex items-center text-sm font-semibold ${
            isWarning ? textColor : "text-slate-900 dark:text-slate-100"
          }`}>
          {dim.name}
          <Icon className={`ml-2 h-4 w-4 ${textColor}`} />
        </h3>
        <span className={`font-mono text-xs font-medium ${textColor}`}>
          {dim.score}%
        </span>
      </div>
      <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={`h-1.5 rounded-full ${barColor}`}
          style={{ width: `${dim.score}%` }}
        />
      </div>
      {dim.claims !== undefined && (
        <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-center dark:border-slate-700">
          <div>
            <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
              {dim.claims}
            </div>
            <div className="text-[11px] text-slate-500">Claims</div>
          </div>
          <div>
            <div className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
              {dim.supported}
            </div>
            <div className="text-[11px] text-slate-500">Supported</div>
          </div>
          <div>
            <div className="font-mono text-xs text-amber-600 dark:text-amber-400">
              {dim.uncertain}
            </div>
            <div className="text-[11px] text-slate-500">Uncertain</div>
          </div>
        </div>
      )}
      {dim.description && !dim.warningNote && (
        <div className="border-t border-slate-200 pt-3 text-sm text-slate-500 dark:border-slate-700">
          {dim.description}
        </div>
      )}
      {dim.warningNote && (
        <div
          className={`border-t pt-3 ${
            isWarning
              ? "border-amber-200/50 dark:border-amber-800/50"
              : "border-slate-200 dark:border-slate-700"
          }`}>
          <div className="flex items-start">
            <Info
              className={`mr-2 mt-0.5 h-4 w-4 flex-shrink-0 ${textColor}`}
            />
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {dim.warningNote.title}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {dim.warningNote.detail.split("`").map((part, i) =>
                  i % 2 === 1 ? (
                    <code
                      key={i}
                      className="mx-0.5 rounded border border-slate-200 bg-slate-100 px-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">
                      {part}
                    </code>
                  ) : (
                    <span key={i}>{part}</span>
                  )
                )}
              </div>
              <button className="mt-3 flex items-center font-medium text-blue-600 hover:underline dark:text-blue-400">
                Inspect Claim
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function IterationTimeline({ iterations }: { iterations: Iteration[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Evaluation Iterations
        </h2>
      </div>
      <div className="relative p-5">
        <div className="absolute bottom-10 top-10 left-[39px] w-px bg-slate-200 dark:bg-slate-700" />
        {iterations.map((iter, i) => (
          <div
            key={iter.number}
            className={`relative z-10 mb-8 flex gap-4 ${
              i < iterations.length - 1 ? "" : "mb-0"
            } ${iter.current ? "" : "opacity-60 hover:opacity-100 transition-opacity"}`}>
            <div
              className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full font-mono text-xs ${
                iter.current
                  ? "bg-blue-600 text-white shadow-[0_0_0_4px_rgba(37,99,235,0.1)]"
                  : "border border-slate-300 bg-white text-slate-500 dark:border-slate-600"
              }`}>
              {iter.number}
            </div>
            <div
              className={`flex-1 rounded-lg border p-4 ${
                iter.current
                  ? "border-2 border-blue-600 bg-white dark:bg-slate-900"
                  : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              }`}>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                      iter.status === "failed"
                        ? "border border-red-200 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
                        : "border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
                    }`}>
                    {iter.statusLabel}
                  </span>
                  <span className="text-sm text-slate-500">
                    Consistency {iter.consistency}%
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500">
                  {iter.time}
                  {iter.current ? " (Current)" : ""}
                </span>
              </div>
              <div className="text-sm text-slate-700 dark:text-slate-300">
                {iter.summary}
              </div>
              {iter.agentNote && (
                <div className="mt-3 flex items-start rounded border border-slate-200 bg-slate-50 p-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                  <span className="mr-2 mt-0.5 text-blue-600 dark:text-blue-400">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 8V4H8" />
                      <rect width="16" height="12" x="4" y="8" rx="2" />
                      <path d="M2 14h2" />
                      <path d="M20 14h2" />
                      <path d="M15 13v2" />
                      <path d="M9 13v2" />
                    </svg>
                  </span>
                  <span>{iter.agentNote}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EvalDetailContent({ item }: { item: EvalDetail }) {
  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex items-end justify-between">
          <div>
            <div className="mb-2 flex items-center text-xs text-slate-500">
              <span className="hover:text-blue-600 cursor-pointer">Workspaces</span>
              <ChevronRight className="mx-1 h-3.5 w-3.5" />
              <span className="hover:text-blue-600 cursor-pointer">Evaluations</span>
              <ChevronRight className="mx-1 h-3.5 w-3.5" />
              <span className="text-slate-800 dark:text-slate-200">
                OAuth Documentation
              </span>
            </div>
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {item.title}
              </h1>
              <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
                {item.statusLabel}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <button className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
              <FileText className="h-4 w-4" />
              View Document
            </button>
            <button className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
              <GitBranch className="h-4 w-4" />
              View Workflow
            </button>
            <button className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
              <BookOpen className="h-4 w-4" />
              Compare Versions
            </button>
          </div>
        </div>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-12 gap-6">
          {/* Left Column */}
          <div className="col-span-12 flex flex-col gap-6 lg:col-span-9">
            {/* Summary Card */}
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Evaluation Summary
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  {item.evalVersion}
                </span>
              </div>
              <div className="flex gap-8 p-5">
                <div className="flex-1">
                  <div className="mb-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {item.passedChecks} / {item.totalChecks}
                  </div>
                  <div className="text-sm text-slate-500">
                    Required checks passed
                  </div>
                  <div className="mt-4 flex gap-4">
                    <div className="flex items-center text-sm text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="mr-1 h-4 w-4" />{" "}
                      {item.warningCount} warnings
                    </div>
                    <div className="flex items-center text-sm text-emerald-600 dark:text-emerald-400">
                      <CheckCircle className="mr-1 h-4 w-4" />{" "}
                      {item.failureCount} failures
                    </div>
                  </div>
                </div>
                <div className="w-px bg-slate-200 dark:bg-slate-700" />
                <div className="grid flex-1 grid-cols-2 gap-x-8 gap-y-4">
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                      Target
                    </div>
                    <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                      {item.target}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                      Evidence Set
                    </div>
                    <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                      {item.evidenceSet}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                      Criteria Profile
                    </div>
                    <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                      {item.criteriaProfile}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                      Dataset
                    </div>
                    <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                      {item.dataset}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Quality Dimensions */}
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Quality Dimensions
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-6 p-5">
                {item.dimensions.map((dim, i) => (
                  <DimensionCard key={i} dim={dim} />
                ))}
              </div>
            </div>

            {/* Evaluation Iterations */}
            <IterationTimeline iterations={item.iterations} />
          </div>

          {/* Right Column */}
          <div className="col-span-12 flex flex-col gap-6 lg:col-span-3">
            {/* Evidence Sources */}
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Evidence Sources
                </h2>
              </div>
              <div className="flex flex-col gap-1 p-2">
                {item.evidenceSources.map((src, i) => {
                  const Icon = src.type === "PRIMARY" ? BookOpen : src.type === "AUTH" ? Code : BookOpen;
                  const badgeStyle =
                    src.type === "PRIMARY"
                      ? "bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-950 dark:text-blue-400 dark:border-blue-800"
                      : "bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
                  return (
                    <a
                      key={i}
                      href="#"
                      className="flex items-center justify-between rounded-lg border border-transparent p-2 transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800">
                      <div className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
                        <Icon className="h-4 w-4 text-slate-400" />
                        {src.name}
                      </div>
                      <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${badgeStyle}`}>
                        {src.type}
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Execution Trace */}
            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Execution Trace
                </h2>
              </div>
              <div className="relative flex-1 p-4">
                <div className="absolute bottom-6 top-6 left-[20px] w-px bg-slate-200 dark:bg-slate-700" />
                <div className="relative z-10 flex flex-col gap-2 font-mono text-[11px] leading-relaxed text-slate-500">
                  {item.trace.map((step, i) => {
                    const dotColor =
                      step.variant === "brand"
                        ? "bg-blue-600"
                        : step.variant === "warning"
                          ? "bg-amber-500"
                          : "bg-slate-300 dark:bg-slate-600";
                    const timeColor =
                      step.variant === "brand"
                        ? "text-blue-600 font-medium dark:text-blue-400"
                        : step.variant === "warning"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-800 dark:text-slate-200";
                    const msgColor =
                      step.variant === "brand"
                        ? "text-blue-600 font-medium dark:text-blue-400"
                        : step.variant === "warning"
                          ? "text-amber-600 dark:text-amber-400"
                          : "";
                    return (
                      <div key={i} className="flex items-start gap-3">
                        <div className={`mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full ${dotColor}`} />
                        <div>
                          <div className={timeColor}>{step.time}</div>
                          <div className={msgColor}>{step.message}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="border-t border-slate-200 p-2 dark:border-slate-700">
                <button className="w-full rounded py-1.5 text-center text-sm text-blue-600 transition-colors hover:bg-slate-50 dark:text-blue-400 dark:hover:bg-slate-800">
                  View Full Logs
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
