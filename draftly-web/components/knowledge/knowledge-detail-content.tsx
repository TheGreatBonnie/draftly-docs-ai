"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Code,
  Edit3,
  ExternalLink,
  HelpCircle,
  History,
  Link as LinkIcon,
  MessageSquare,
  Network,
  PlusCircle,
  Scale,
  Search,
  Verified,
} from "lucide-react";
import type {
  KnowledgeDetail,
  SourcePanel,
  LineageStep,
  RelationshipGroup,
} from "./knowledge-detail-data";

const variantColors = {
  success: "text-emerald-600 dark:text-emerald-400",
  info: "text-cyan-600 dark:text-cyan-400",
  brand: "text-blue-600 dark:text-blue-400",
  warning: "text-amber-600 dark:text-amber-400",
} as const;

const statusStyles: Record<string, { badge: string; dot: string }> = {
  verified: {
    badge:
      "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  "needs-verification": {
    badge:
      "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
    dot: "bg-amber-500",
  },
  stale: {
    badge:
      "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    dot: "bg-slate-400",
  },
};

function PrimarySource({ panel }: { panel: SourcePanel }) {
  const lines = panel.content.split("\n");
  const sectionLabel = lines[0];
  const body = lines.slice(2).join("\n");

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          {panel.label}
        </h2>
        <span className="font-mono text-xs text-slate-500">{panel.title}</span>
      </div>
      <div className="p-5">
        <div className="rounded border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <div className="mb-2 border-b border-slate-200 pb-2 text-slate-500 dark:border-slate-700">
            {sectionLabel}
          </div>
          <p className="whitespace-pre-wrap leading-relaxed">{body}</p>
        </div>
        {panel.link && (
          <div className="mt-4 flex justify-end">
            <Link
              href={panel.link}
              className="flex items-center gap-1 text-sm text-blue-600 hover:underline dark:text-blue-400">
              View full specification
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function SupportingSource({ panel }: { panel: SourcePanel }) {
  const Icon = panel.label.includes("GitHub") ? Code : MessageSquare;
  const iconColor = panel.label.includes("GitHub")
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-amber-600 dark:text-amber-400";

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-700 dark:bg-slate-800">
        <Icon className={`h-4 w-4 ${iconColor}`} />
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {panel.label}
        </span>
      </div>
      <div className="p-4">
        <div className="mb-2 font-mono text-xs text-blue-600 hover:underline dark:text-blue-400">
          {panel.title}
        </div>
        <p className="line-clamp-3 text-sm text-slate-600 dark:text-slate-400">
          {panel.content}
        </p>
      </div>
    </div>
  );
}

function LineageTrail({ steps }: { steps: LineageStep[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        <Network className="h-5 w-5" />
        Lineage
      </h2>
      <div className="relative space-y-4 pl-6 before:absolute before:inset-y-2 before:left-[5.5px] before:w-px before:bg-slate-200 dark:before:bg-slate-700">
        {steps.map((step, i) => (
          <div key={i} className="relative">
            <div
              className={`absolute -left-6 mt-1 h-3 w-3 rounded-full ${
                step.active
                  ? "bg-blue-600 shadow-[0_0_0_4px_rgba(37,99,235,0.1)]"
                  : step.highlight
                    ? "bg-emerald-500"
                    : "border-2 border-slate-300 bg-white dark:border-slate-600"
              }`}
            />
            <div
              className={`text-sm font-semibold ${
                step.active
                  ? "text-blue-600 dark:text-blue-400"
                  : step.highlight
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-800 dark:text-slate-200"
              }`}>
              {step.label}
            </div>
            <div className="text-xs text-slate-500">{step.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Relationships({ groups }: { groups: RelationshipGroup[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
        Relationships
      </h2>
      {groups.map((group, gi) => (
        <div key={gi} className={gi < groups.length - 1 ? "mb-4" : undefined}>
          <h3 className="mb-2 font-mono text-xs uppercase tracking-wider text-slate-500">
            {group.heading}
          </h3>
          <div className="flex flex-wrap gap-2">
            {group.tags.map((tag, ti) => (
              <span
                key={ti}
                className="inline-flex items-center gap-1 cursor-pointer rounded border border-slate-200 bg-slate-50 px-2 py-1 text-sm text-slate-700 transition-colors hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500">
                {group.heading === "Related Entities" && (
                  <LinkIcon className="h-3.5 w-3.5" />
                )}
                {tag}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function HistoryEventIcon({
  variant,
}: {
  variant: "success" | "info" | "brand" | "warning";
}) {
  if (variant === "success") return <Verified className="h-4 w-4" />;
  if (variant === "info") return <Edit3 className="h-4 w-4" />;
  if (variant === "warning") return <HelpCircle className="h-4 w-4" />;
  return <PlusCircle className="h-4 w-4" />;
}

export function KnowledgeDetailContent({ item }: { item: KnowledgeDetail }) {
  const s = statusStyles[item.status] ?? statusStyles.verified;
  const primary = item.sources.filter((p) => p.type === "primary");
  const supporting = item.sources.filter((p) => p.type === "supporting");

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4">
          <Link
            href="/knowledge"
            className="flex w-fit items-center gap-2 text-sm text-slate-500 transition-colors hover:text-blue-600 dark:hover:text-blue-400">
            <ArrowLeft className="h-4 w-4" />
            Back to Knowledge
          </Link>
          <div className="flex items-start justify-between">
            <div>
              <div className="mb-2 flex items-center gap-3">
                <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  {item.entity}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-medium ${s.badge}`}>
                  <span className={`mr-1 h-1.5 w-1.5 rounded-full ${s.dot}`} />
                  {item.statusLabel}
                </span>
                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  {item.tag}
                </span>
              </div>
              <p className="max-w-3xl leading-relaxed text-slate-700 dark:text-slate-300">
                {item.description}
              </p>
              <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  Last verified: {item.lastVerified}
                </span>
                <span className="flex items-center gap-1">
                  <Scale className="h-3.5 w-3.5" />
                  Authority: {item.authority}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                <History className="h-4 w-4" />
                View History
              </button>
              <button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
                <Search className="h-4 w-4" />
                Inspect Evidence
              </button>
            </div>
          </div>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Sources */}
          <div className="space-y-6 lg:col-span-2">
            {primary.map((panel, i) => (
              <PrimarySource key={i} panel={panel} />
            ))}
            {supporting.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {supporting.map((panel, i) => (
                  <SupportingSource key={i} panel={panel} />
                ))}
              </div>
            )}
          </div>

          {/* Right: Lineage + Relationships */}
          <div className="space-y-6">
            <LineageTrail steps={item.lineage} />
            <Relationships groups={item.relationships} />
          </div>
        </div>

        {/* Verification History Table */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Verification History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  <th className="px-4 py-2 font-mono text-xs uppercase tracking-wider text-slate-500">
                    Date
                  </th>
                  <th className="px-4 py-2 font-mono text-xs uppercase tracking-wider text-slate-500">
                    Event
                  </th>
                  <th className="px-4 py-2 font-mono text-xs uppercase tracking-wider text-slate-500">
                    Actor
                  </th>
                  <th className="px-4 py-2 font-mono text-xs uppercase tracking-wider text-slate-500">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {item.history.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${
                      i === item.history.length - 1 ? "border-b-0" : ""
                    }`}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                      {row.date}
                    </td>
                    <td
                      className={`px-4 py-3 font-medium ${variantColors[row.eventVariant]} flex items-center gap-1`}>
                      <HistoryEventIcon variant={row.eventVariant} />
                      {row.event}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {row.actor}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-500">
                      {row.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
