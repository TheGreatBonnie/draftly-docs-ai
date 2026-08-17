"use client";

import { RefreshCw } from "lucide-react";
import { ConnectionDetail } from "@/components/integrations/connection-detail";
import { SlackDetailContent } from "@/components/integrations/slack-detail-content";

const tabs = [
  { label: "Overview", active: true },
  { label: "Channels", active: false },
  { label: "Events", active: false },
  { label: "Agents", active: false },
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
      <RefreshCw className="h-4 w-4" /> Sync Now
    </button>
    <button className="rounded border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400">
      Disconnect
    </button>
  </>
);

export default function SlackIntegrationPage() {
  return (
    <ConnectionDetail
      title="Slack Integration"
      subtitle="Connected to RelayOps Workspace"
      statusBadge={statusBadge}
      headerActions={headerActions}
      tabs={tabs}>
      <SlackDetailContent />
    </ConnectionDetail>
  );
}
