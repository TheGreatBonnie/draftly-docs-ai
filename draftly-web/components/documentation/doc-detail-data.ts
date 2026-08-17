export interface QualityMetric {
  label: string;
  value: number;
  color: string;
}

export interface ProvenanceNode {
  label: string;
  detail: string;
  active?: boolean;
  link?: { label: string; href: string };
}

export interface DocDetail {
  slug: string;
  title: string;
  description: string;
  version: string;
  category: string;
  status: "published" | "needs-review" | "needs-verification" | "stale";
  statusLabel: string;
  lastUpdated: string;
  trigger: string;
  triggerHref: string;
  qualityMetrics: QualityMetric[];
  provenance: ProvenanceNode[];
}

export const docDetails: Record<string, DocDetail> = {
  "authentication-guide": {
    slug: "authentication-guide",
    title: "Authentication Guide",
    description:
      "Comprehensive guide for implementing OAuth2 and API Key authentication in the Draftly API ecosystem.",
    version: "v2.1",
    category: "API-REF",
    status: "published",
    statusLabel: "Published & Synced",
    lastUpdated: "2m ago",
    trigger: "PR #482",
    triggerHref: "#",
    qualityMetrics: [
      { label: "Faithfulness", value: 96, color: "bg-emerald-500" },
      { label: "Completeness", value: 98, color: "bg-emerald-500" },
      { label: "Consistency", value: 94, color: "bg-emerald-500" },
    ],
    provenance: [
      { label: "GitHub PR Merged", detail: '#482 "OAuth Update"', link: { label: "#482", href: "#" } },
      { label: "Webhook Signal Received", detail: "Agent Triggered" },
      { label: "Workflow Executed", detail: "", link: { label: "View Run log", href: "#" } },
      { label: "Doc Generated", detail: "Authentication Guide v2.1", active: true },
    ],
  },
};
