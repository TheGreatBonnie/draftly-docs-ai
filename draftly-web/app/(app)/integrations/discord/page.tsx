"use client";

import { RefreshCw, MoreVertical } from "lucide-react";
import { ConnectionDetail } from "@/components/integrations/connection-detail";
import { DiscordDetailContent } from "@/components/integrations/discord-detail-content";

const tabs = [
  { label: "Overview", active: true },
  { label: "Channels", active: false },
  { label: "Events", active: false },
  { label: "Bot", active: false },
  { label: "Health", active: false },
];

const statusBadge = (
  <span className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-medium text-amber-600 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" /> Needs Attention
  </span>
);

const headerActions = (
  <>
    <button className="flex items-center gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <RefreshCw className="h-4 w-4" /> Sync Now
    </button>
    <button className="rounded border border-slate-200 bg-white px-2 py-1.5 text-slate-500 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700">
      <MoreVertical className="h-4 w-4" />
    </button>
  </>
);

export default function DiscordIntegrationPage() {
  return (
    <ConnectionDetail
      title="Discord Integration"
      subtitle="RelayOps Community"
      statusBadge={statusBadge}
      headerActions={headerActions}
      tabs={tabs}>
      <DiscordDetailContent />
    </ConnectionDetail>
  );
}
