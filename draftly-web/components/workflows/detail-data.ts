import {
  Check,
  RefreshCw,
  Pen,
  ClipboardCheck,
  BarChart3,
  User,
  Send,
} from "lucide-react";

export type StageNodeStatus = "complete" | "running" | "queued" | "waiting";

export interface StageNode {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  status: StageNodeStatus;
}

export interface LogEntry {
  time: string;
  message: string;
  color?: "default" | "info" | "success" | "primary";
}

export interface EvidenceItem {
  icon: string;
  label: string;
  href: string;
}

export interface EvalCriterion {
  name: string;
  status: string;
  pending: boolean;
}

export const stageNodes: StageNode[] = [
  { name: "Planner", icon: Check, status: "complete" },
  { name: "Researcher", icon: RefreshCw, status: "running" },
  { name: "Writer", icon: Pen, status: "queued" },
  { name: "Checker", icon: ClipboardCheck, status: "queued" },
  { name: "Evaluate", icon: BarChart3, status: "queued" },
  { name: "Review", icon: User, status: "waiting" },
  { name: "Publish", icon: Send, status: "queued" },
];

export const logEntries: LogEntry[] = [
  { time: "09:42:18", message: "Workflow created from PR trigger." },
  { time: "09:42:19", message: "Planner agent initialized.", color: "info" },
  { time: "09:42:24", message: "Retrieved GitHub PR #482 content." },
  {
    time: "09:42:25",
    message: "Parsed 2 file changes. Identifying documentation targets.",
  },
  {
    time: "09:42:28",
    message: "Execution plan generated.",
    color: "success",
  },
  {
    time: "09:42:29",
    message: "Researcher agent started.",
    color: "info",
  },
  {
    time: "09:42:32",
    message: "Querying internal knowledge base for 'OAuth callbacks'.",
  },
  {
    time: "09:42:35",
    message: "> Evaluating source relevance...",
    color: "primary",
  },
];

export const evidenceItems: EvidenceItem[] = [
  { icon: "code", label: "GitHub PR #482", href: "#" },
  { icon: "api", label: "API Spec v2.1 (Diff)", href: "#" },
  { icon: "forum", label: "Slack #engineering (Oct 12)", href: "#" },
];

export const evaluationCriteria: EvalCriterion[] = [
  { name: "Faithfulness", status: "Pending", pending: true },
  { name: "Completeness", status: "Pending", pending: true },
  { name: "Consistency", status: "Pending", pending: true },
  { name: "Human Review", status: "Pending", pending: true },
];

export const sources = [
  "OAuth_RFC_6749.pdf",
  "api_v2_spec.yaml",
  "internal_auth_wiki.md",
];

export const diffLines = [
  { type: "header" as const, text: "@@ -45,8 +45,10 @@" },
  {
    type: "context" as const,
    text: "  To implement the OAuth 2.0 authorization code flow, start by",
  },
  {
    type: "context" as const,
    text: "  redirecting the user to the `/authorize` endpoint.",
  },
  {
    type: "removed" as const,
    text: "- The callback URL must be registered in your developer dashboard.",
  },
  {
    type: "added" as const,
    text: "+ The callback URL must exactly match one registered in your developer dashboard.",
  },
  {
    type: "added" as const,
    text: "+ Note: As of v2.1, wildcard subdomains in callback URLs are no longer supported.",
  },
  {
    type: "context" as const,
    text: "  Upon successful authorization, the server will redirect back",
  },
  {
    type: "context" as const,
    text: "  to your application with a temporary `code` parameter.",
  },
];
