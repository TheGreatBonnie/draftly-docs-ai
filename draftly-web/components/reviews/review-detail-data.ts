import type { ReviewPriority, ReviewScore } from "./data";

export interface QualityMetric {
  label: string;
  value: number;
  color: string;
}

export interface DiffLine {
  type: "add" | "remove" | "context";
  line: number;
  content: string;
}

export interface ReviewComment {
  id: string;
  author: string;
  avatar: string;
  time: string;
  body: string;
}

export interface SourceRef {
  icon: string;
  iconColor: string;
  label: string;
  meta: string;
}

export interface ProvenanceStep {
  label: string;
  detail: string;
}

export interface ReviewDetail {
  id: string;
  title: string;
  description: string;
  priority: ReviewPriority;
  sourceLabel: string;
  score: ReviewScore;
  scorePercent: number;
  status: "pending" | "in-review" | "changes-requested" | "approved";
  statusLabel: string;
  requestedBy: string;
  requestedAt: string;
  documentVersion: string;
  category: string;
  qualityMetrics: QualityMetric[];
  diff: DiffLine[];
  comments: ReviewComment[];
  checklist: string[];
  sources: SourceRef[];
  provenance: ProvenanceStep[];
}

export const reviewDetails: Record<string, ReviewDetail> = {
  "1": {
    id: "1",
    title: "Update OAuth 2.0 Flow Guide",
    description:
      "Updates the authentication guide to reflect the new OAuth 2.0 authorization code flow with PKCE support.",
    priority: "critical",
    sourceLabel: "PR #482",
    score: "passed",
    scorePercent: 98,
    status: "in-review",
    statusLabel: "In Review",
    requestedBy: "sarah.chen",
    requestedAt: "2 hours ago",
    documentVersion: "v2.1",
    category: "API-REF",
    qualityMetrics: [
      { label: "Faithfulness", value: 98, color: "bg-emerald-500" },
      { label: "Completeness", value: 96, color: "bg-emerald-500" },
      { label: "Consistency", value: 94, color: "bg-emerald-500" },
    ],
    diff: [
      { type: "context", line: 14, content: "## OAuth 2.0 Flow" },
      { type: "context", line: 15, content: "" },
      { type: "remove", line: 16, content: "When integrating Draftly into a third-party application," },
      { type: "remove", line: 17, content: "use the standard authorization code grant type." },
      { type: "add", line: 16, content: "When integrating Draftly into a third-party application," },
      { type: "add", line: 17, content: "use the authorization code grant type with PKCE for enhanced security." },
      { type: "add", line: 18, content: "This flow eliminates the need for a client secret on the client side." },
      { type: "context", line: 19, content: "" },
      { type: "context", line: 20, content: "### 1. Requesting Authorization" },
      { type: "remove", line: 21, content: "Redirect the user to our authorization endpoint:" },
      { type: "add", line: 21, content: "Generate a PKCE code verifier and challenge, then redirect:" },
    ],
    comments: [
      {
        id: "c1",
        author: "alex.morgan",
        avatar: "AM",
        time: "1h ago",
        body: "Looks good! The PKCE explanation is clear. One suggestion: mention the code verifier length requirement (43-128 chars).",
      },
      {
        id: "c2",
        author: "jordan.park",
        avatar: "JP",
        time: "45m ago",
        body: "Agreed with Alex. Also, should we mention that the code challenge method should be S256?",
      },
    ],
    checklist: [
      "Code snippets match latest SDK patterns",
      "Security warnings are prominent",
      "Tone matches brand guidelines",
      "Links to related PRs are active",
    ],
    sources: [
      {
        icon: "api",
        iconColor: "text-blue-600",
        label: "API Spec v2.1 (OpenAPI)",
        meta: "Parsed 8 endpoints",
      },
      {
        icon: "forum",
        iconColor: "text-pink-500",
        label: "#eng-auth-migration",
        meta: "Slack Thread \u00b7 24 messages",
      },
    ],
    provenance: [
      { label: "Signal Detected", detail: "Webhook from GitHub PR #482" },
      { label: "Agent: Tech Researcher", detail: "Extracted diff, queried Slack DB" },
      { label: "Agent: Tech Writer", detail: "Drafted diff for auth guide" },
    ],
  },
  "2": {
    id: "2",
    title: "New Rate Limiting Policies",
    description:
      "Documents the updated rate limiting policies for the Draftly API including per-tier limits and retry headers.",
    priority: "high",
    sourceLabel: "PR #491",
    score: "warn",
    scorePercent: 72,
    status: "changes-requested",
    statusLabel: "Changes Requested",
    requestedBy: "jordan.park",
    requestedAt: "6 hours ago",
    documentVersion: "v1.8",
    category: "API-REF",
    qualityMetrics: [
      { label: "Faithfulness", value: 78, color: "bg-amber-500" },
      { label: "Completeness", value: 65, color: "bg-amber-500" },
      { label: "Consistency", value: 72, color: "bg-amber-500" },
    ],
    diff: [
      { type: "context", line: 1, content: "# Rate Limiting" },
      { type: "context", line: 2, content: "" },
      { type: "add", line: 3, content: "## Tier-Based Limits" },
      { type: "add", line: 4, content: "" },
      { type: "add", line: 5, content: "| Tier | Requests/min | Burst |" },
      { type: "add", line: 6, content: "|------|-------------|-------|" },
      { type: "add", line: 7, content: "| Free | 60 | 100 |" },
      { type: "add", line: 8, content: "| Pro | 300 | 500 |" },
      { type: "add", line: 9, content: "| Enterprise | 1000 | 2000 |" },
    ],
    comments: [
      {
        id: "c1",
        author: "sarah.chen",
        avatar: "SC",
        time: "3h ago",
        body: "The Free tier limit seems too generous compared to our current implementation. Can you verify against the actual config?",
      },
    ],
    checklist: [
      "Rate limits match production config",
      "Tier names are consistent with billing",
      "Retry headers documented",
    ],
    sources: [
      {
        icon: "api",
        iconColor: "text-blue-600",
        label: "API Spec v2.1 (OpenAPI)",
        meta: "Parsed 5 endpoints",
      },
    ],
    provenance: [
      { label: "Signal Detected", detail: "Webhook from GitHub PR #491" },
      { label: "Agent: Tech Writer", detail: "Drafted rate limiting docs" },
    ],
  },
  "3": {
    id: "3",
    title: "Deprecate v1 Search Endpoints",
    description:
      "Migration guide for moving from v1 search endpoints to the new v2 search API with improved filtering.",
    priority: "medium",
    sourceLabel: "Jira ENG-102",
    score: "fail",
    scorePercent: 41,
    status: "changes-requested",
    statusLabel: "Changes Requested",
    requestedBy: "alex.morgan",
    requestedAt: "1 day ago",
    documentVersion: "v1.0",
    category: "MIGRATION",
    qualityMetrics: [
      { label: "Faithfulness", value: 45, color: "bg-red-500" },
      { label: "Completeness", value: 38, color: "bg-red-500" },
      { label: "Consistency", value: 40, color: "bg-red-500" },
    ],
    diff: [
      { type: "context", line: 1, content: "# v1 Search Deprecation" },
      { type: "context", line: 2, content: "" },
      { type: "add", line: 3, content: "## Migration Timeline" },
      { type: "add", line: 4, content: "- v1 endpoints deprecated: Jan 15, 2025" },
      { type: "add", line: 5, content: "- v1 endpoints removed: Mar 15, 2025" },
    ],
    comments: [],
    checklist: [
      "Migration timeline is accurate",
      "v2 endpoint examples are correct",
      "Deprecation warnings are clear",
    ],
    sources: [
      {
        icon: "description",
        iconColor: "text-blue-600",
        label: "v1 Search API Docs",
        meta: "Legacy reference",
      },
    ],
    provenance: [
      { label: "Signal Detected", detail: "Jira ENG-102 created" },
      { label: "Agent: Tech Writer", detail: "Drafted migration guide" },
    ],
  },
};
