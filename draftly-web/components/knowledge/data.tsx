import type { ComponentType } from "react";

export type KnowledgeStatus = "verified" | "needs-verification" | "stale";

export interface ProvenanceSource {
  icon: ComponentType<{ className?: string }>;
  label: string;
}

export interface KnowledgeRow {
  id: string;
  slug: string;
  entity: string;
  description: string;
  status: KnowledgeStatus;
  statusLabel: string;
  provenance: ProvenanceSource[];
  lastUpdated: string;
}

export const knowledgeStats = {
  total: "12,842",
  verified: "9,421",
  needsVerification: "317",
  stale: "86",
};

export const knowledgeRows: KnowledgeRow[] = [
  {
    id: "1",
    slug: "1",
    entity: "OAuth callback URLs",
    description: '"OAuth applications must use a registered callback URL."',
    status: "verified",
    statusLabel: "Verified",
    provenance: [{ icon: BookIcon, label: "OAuth API Specification" }],
    lastUpdated: "2 min ago",
  },
  {
    id: "2",
    slug: "2",
    entity: "API key deprecation",
    description: '"API keys are deprecated in v2.8 and should be replaced with OAuth."',
    status: "verified",
    statusLabel: "Verified",
    provenance: [
      { icon: GitMergeIcon, label: "GitHub PR #471" },
      { icon: ArticleIcon, label: "Release Notes v2.8" },
    ],
    lastUpdated: "4 hrs ago",
  },
  {
    id: "3",
    slug: "3",
    entity: "Webhook retry behavior",
    description: '"Webhook delivery retries occur with exponential backoff."',
    status: "needs-verification",
    statusLabel: "Needs Verification",
    provenance: [{ icon: ForumIcon, label: "Discord #support" }],
    lastUpdated: "Yesterday",
  },
];

function BookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

function GitMergeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
    </svg>
  );
}

function ArticleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
    </svg>
  );
}

function ForumIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 0 1-.825-.242m9.345-8.334a2.126 2.126 0 0 0-.476-.095 48.64 48.64 0 0 0-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0 0 11.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
    </svg>
  );
}
