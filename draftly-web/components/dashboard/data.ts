import {
  Activity,
  AlertTriangle,
  Boxes,
  Bot,
  BookOpen,
  FileCheck2,
  FileText,
  GitBranch,
  Inbox,
  LayoutDashboard,
  ScrollText,
  Send,
  Shield,
  Zap,
} from "lucide-react";

export type NavItem = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  href?: string;
};

export const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Detect",
    items: [
      { label: "Integrations", icon: Boxes, href: "/integrations" },
    ],
  },
  {
    label: "Execute",
    items: [
      { label: "Workflows", icon: LayoutDashboard, badge: "4", href: "/workflows" },
      { label: "Agents", icon: Bot, href: "/agents" },
      { label: "Knowledge", icon: BookOpen, href: "/knowledge" },
      { label: "Documentation", icon: ScrollText, href: "/documentation" },
    ],
  },
  {
    label: "Govern",
    items: [
      { label: "Evaluations", icon: FileCheck2, href: "/evaluations" },
      { label: "Reviews", icon: FileText, badge: "3", href: "/reviews" },
      { label: "Reviewers", icon: Shield, href: "/reviewers" },
    ],
  },
];

export const pulseMetrics = [
  {
    label: "Documentation",
    value: "Healthy",
    meta: "128 current",
    icon: FileText,
    tone: "green",
  },
  {
    label: "Knowledge",
    value: "96%",
    meta: "Up to date",
    icon: Activity,
    tone: "green",
  },
  { label: "Workflows", value: "3", meta: "Running", icon: Zap, tone: "blue" },
  {
    label: "Evaluations",
    value: "2",
    meta: "Pending",
    icon: AlertTriangle,
    tone: "amber",
  },
  {
    label: "Reviews",
    value: "4",
    meta: "Waiting",
    icon: Shield,
    tone: "purple",
  },
  {
    label: "Publishing",
    value: "Operational",
    meta: "No issues",
    icon: Send,
    tone: "green",
  },
] as const;

export const workflows = [
  {
    title: "Documentation Impact Analysis",
    source: "GitHub PR #482",
    progress: 72,
    step: "Impact Analysis",
    agent: "Research Agent",
    time: "2m",
    tone: "blue",
  },
  {
    title: "OAuth Migration Documentation",
    source: "Slack #engineering",
    progress: 91,
    step: "Writing Documentation",
    agent: "Documentation Agent",
    time: "1m",
    tone: "slate",
  },
  {
    title: "API Reference Update",
    source: "Release v2.8",
    progress: 34,
    step: "Knowledge Update",
    agent: "Knowledge Curator",
    time: "4m",
    tone: "blue",
  },
];

export const signals = [
  {
    source: "GitHub",
    time: "2m ago",
    title: "PR #482 merged",
    detail: '"Replace API key authentication with OAuth"',
    icon: GitBranch,
  },
  {
    source: "Slack #engineering",
    time: "18m ago",
    title: '"OAuth migration is now required for SDK clients"',
    detail: "",
    icon: FileText,
  },
  {
    source: "Discord #developers",
    time: "41m ago",
    title: '"How do I migrate from API keys?"',
    detail: "",
    icon: Inbox,
  },
  {
    source: "GitHub",
    time: "1h ago",
    title: "Release v2.8 published",
    detail: "",
    icon: GitBranch,
  },
];

export const agents = [
  {
    name: "Research Agent",
    status: "Completed",
    task: "OAuth migration research",
    time: "2m ago",
    tone: "green",
  },
  {
    name: "Documentation Agent",
    status: "In progress",
    task: "Updating Authentication Guide",
    time: "1m ago",
    tone: "blue",
  },
  {
    name: "Knowledge Curator",
    status: "Completed",
    task: "Updated OAuth migration knowledge",
    time: "3m ago",
    tone: "green",
  },
  {
    name: "Evaluation Agent",
    status: "Queued",
    task: "Authentication Guide",
    time: "1m ago",
    tone: "amber",
  },
  {
    name: "Review Coordinator",
    status: "Waiting",
    task: "Awaiting API Maintainers",
    time: "5m ago",
    tone: "purple",
  },
];

export const docs = [
  [
    "Authentication Guide",
    "Updated OAuth migration instructions",
    "Triggered by PR #482",
    "8m ago",
  ],
  [
    "API Reference",
    "Added /oauth/token endpoint",
    "Triggered by release v2.8",
    "26m ago",
  ],
  [
    "Troubleshooting Guide",
    "Added API-key migration issue",
    "Triggered by Discord discussion",
    "1h ago",
  ],
  [
    "SDK Migration Guide",
    "Updated authentication examples",
    "Triggered by Slack conversation",
    "2h ago",
  ],
];

export const attention = [
  {
    type: "Review required",
    title: "Authentication Migration Guide",
    detail: "High impact change • Evaluation: 96%",
    action: "Review",
    tone: "purple",
  },
  {
    type: "Evaluation failed",
    title: "API Reference",
    detail: "Completeness below threshold",
    action: "Investigate",
    tone: "red",
  },
  {
    type: "Knowledge conflict",
    title: "OAuth authentication",
    detail: "Conflicting information detected",
    action: "Resolve",
    tone: "amber",
  },
];

export const activity = [
  [
    "08:42",
    "Documentation Agent updated",
    "Authentication Guide",
    "Documentation",
    "green",
  ],
  [
    "08:39",
    "Evaluation passed for",
    "Authentication Guide (96%)",
    "Evaluations",
    "green",
  ],
  [
    "08:37",
    "Knowledge Curator updated",
    "OAuth migration knowledge",
    "Knowledge",
    "green",
  ],
  [
    "08:34",
    "Research Agent completed",
    "PR #482 analysis",
    "Workflows",
    "blue",
  ],
  ["08:31", "Draftly detected", "PR #482 in relayops/api", "Signals", "slate"],
  ["08:29", "GitHub release", "v2.8 detected", "Signals", "slate"],
] as const;
