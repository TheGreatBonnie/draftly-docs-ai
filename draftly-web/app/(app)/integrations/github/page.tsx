"use client";

import { RefreshCw, Pause, Unlink } from "lucide-react";
import { ConnectionDetail } from "@/components/integrations/connection-detail";
import { GithubDetailContent } from "@/components/integrations/github-detail-content";

const tabs = [
  { label: "Overview", active: true },
  { label: "Sources", active: false },
  { label: "Events", active: false },
  { label: "Permissions", active: false },
  { label: "Workflows", active: false },
  { label: "Health", active: false },
];

const statusBadge = (
  <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-medium text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400">
    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Connected
  </span>
);

const headerActions = (
  <>
    <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <RefreshCw className="h-4 w-4" /> Refresh
    </button>
    <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <Pause className="h-4 w-4" /> Pause
    </button>
    <button className="flex items-center gap-2 rounded border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400">
      <Unlink className="h-4 w-4" /> Disconnect
    </button>
  </>
);

export default function GithubIntegrationPage() {
  return (
    <ConnectionDetail
      title="GitHub Integration"
      subtitle="Account: RelayOps Organization"
      statusBadge={statusBadge}
      headerActions={headerActions}
      tabs={tabs}>
      <GithubDetailContent />
    </ConnectionDetail>
  );
}
