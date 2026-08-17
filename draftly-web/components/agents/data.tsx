import type { ComponentType } from "react";

export type AgentStatus = "idle" | "running" | "waiting" | "degraded" | "disabled";

export type ExecutionStepStatus = "complete" | "running" | "queued";

export interface ExecutionStep {
  label: string;
  status: ExecutionStepStatus;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  status: AgentStatus;
  activity: string;
  activitySub: string;
  performance: string;
  performancePercent: number;
  performanceColor: string;
  performanceLabel: string;
  capabilities: string[];
  tools: { name: string; enabled: boolean }[];
  executionSteps: ExecutionStep[];
  history: { label: string; result: "success" | "failed"; detail: string }[];
}

export const agents: Agent[] = [
  {
    id: "planner",
    name: "Planner",
    description:
      "Creates structured documentation plans and routes tasks to specialized agents.",
    icon: Route,
    status: "idle",
    activity: "Created OAuth documentation plan",
    activitySub: "Used by 4 workflows",
    performance: "100% Reliability",
    performancePercent: 100,
    performanceColor: "bg-emerald-500",
    performanceLabel: "Reliability",
    capabilities: ["Task Planning", "Priority Scoring", "Dependency Mapping", "Workflow Routing"],
    tools: [
      { name: "GitHub API", enabled: true },
      { name: "Jira API", enabled: true },
      { name: "Linear API", enabled: false },
    ],
    executionSteps: [
      { label: "Scanning repositories", status: "complete" },
      { label: "Analyzing PR diffs", status: "complete" },
      { label: "Building task plan", status: "complete" },
    ],
    history: [
      { label: "OAuth Update plan", result: "success", detail: "4 tasks created • 1.2s" },
      { label: "API Migration plan", result: "success", detail: "6 tasks created • 1.8s" },
      { label: "Webhook Docs plan", result: "success", detail: "3 tasks created • 0.9s" },
    ],
  },
  {
    id: "researcher",
    name: "Researcher",
    description:
      "Finds authoritative evidence across connected sources to support documentation claims.",
    icon: Search,
    status: "running",
    activity: "OAuth Documentation Update",
    activitySub: "Searching API specification (3 sources)",
    performance: "45% Task progress",
    performancePercent: 45,
    performanceColor: "bg-sky-500",
    performanceLabel: "Task progress",
    capabilities: [
      "Source Discovery",
      "Repository Search",
      "Documentation Search",
      "Conversation Search",
      "Evidence Collection",
      "Source Ranking",
    ],
    tools: [
      { name: "GitHub Search", enabled: true },
      { name: "Slack Search", enabled: true },
      { name: "Knowledge Search", enabled: true },
      { name: "Discord Search", enabled: false },
    ],
    executionSteps: [
      { label: "GitHub PRs", status: "complete" },
      { label: "API Spec", status: "complete" },
      { label: "Slack Search", status: "running" },
      { label: "Knowledge Base", status: "queued" },
    ],
    history: [
      { label: "OAuth Update", result: "success", detail: "Success • 12.4s" },
      { label: "API Migration", result: "success", detail: "Success • 18.7s" },
      { label: "Webhook Docs", result: "failed", detail: "Failed (Rate Limit) • 8.2s" },
    ],
  },
  {
    id: "writer",
    name: "Writer",
    description:
      "Transforms research and structured data into high-quality documentation content.",
    icon: Pen,
    status: "idle",
    activity: "Authentication Guide draft",
    activitySub: "Completed 12m ago",
    performance: "92% Acceptance",
    performancePercent: 92,
    performanceColor: "bg-emerald-500",
    performanceLabel: "Acceptance",
    capabilities: ["Prose Generation", "Code Examples", "Formatting", "Tone Matching"],
    tools: [
      { name: "Template Engine", enabled: true },
      { name: "Style Guide", enabled: true },
      { name: "Code Formatter", enabled: true },
    ],
    executionSteps: [
      { label: "Research gathered", status: "complete" },
      { label: "Draft generated", status: "complete" },
      { label: "Formatting applied", status: "complete" },
    ],
    history: [
      { label: "Auth Guide draft", result: "success", detail: "Success • 34.2s" },
      { label: "Webhook docs draft", result: "success", detail: "Success • 22.1s" },
    ],
  },
  {
    id: "fact-checker",
    name: "Fact Checker",
    description:
      "Validates documentation claims against primary sources and evidence.",
    icon: ClipboardCheck,
    status: "idle",
    activity: "119/124 claims verified",
    activitySub: "Last batch: 4m ago",
    performance: "96% Success rate",
    performancePercent: 96,
    performanceColor: "bg-emerald-500",
    performanceLabel: "Success rate",
    capabilities: ["Claim Extraction", "Source Verification", "Confidence Scoring", "Cross-Validation"],
    tools: [
      { name: "Evidence Store", enabled: true },
      { name: "API Validator", enabled: true },
      { name: "Link Checker", enabled: true },
    ],
    executionSteps: [
      { label: "Extracting claims", status: "complete" },
      { label: "Verifying against sources", status: "complete" },
      { label: "Building confidence scores", status: "complete" },
    ],
    history: [
      { label: "Auth Guide claims", result: "success", detail: "119/124 verified • 22.1s" },
      { label: "Webhook claims", result: "failed", detail: "8 failed (insufficient sources) • 14.3s" },
    ],
  },
  {
    id: "evaluator",
    name: "Evaluator",
    description:
      "Measures output quality against defined criteria and quality gates.",
    icon: BarChart3,
    status: "idle",
    activity: "Faithfulness regression detected",
    activitySub: "In 'OAuth Update' PR",
    performance: "88% Pass rate",
    performancePercent: 88,
    performanceColor: "bg-amber-500",
    performanceLabel: "Pass rate",
    capabilities: ["Quality Scoring", "Regression Detection", "Benchmark Comparison", "Threshold Evaluation"],
    tools: [
      { name: "Quality Gates", enabled: true },
      { name: "Benchmark DB", enabled: true },
      { name: "Metrics API", enabled: true },
    ],
    executionSteps: [
      { label: "Running quality checks", status: "complete" },
      { label: "Comparing benchmarks", status: "complete" },
      { label: "Generating report", status: "complete" },
    ],
    history: [
      { label: "OAuth Update eval", result: "failed", detail: "Faithfulness regression • 5.1s" },
      { label: "API Migration eval", result: "success", detail: "All gates passed • 4.2s" },
    ],
  },
  {
    id: "reviewer",
    name: "Reviewer",
    description:
      "Gatekeeper agent that requires human approval before content progresses.",
    icon: Shield,
    status: "waiting",
    activity: "Authentication Guide",
    activitySub: "Awaiting human approval",
    performance: "14h elapsed",
    performancePercent: 0,
    performanceColor: "bg-amber-500",
    performanceLabel: "elapsed",
    capabilities: ["Approval Routing", "Change Detection", "Risk Assessment", "Notification"],
    tools: [
      { name: "GitHub Review", enabled: true },
      { name: "Slack Notify", enabled: true },
      { name: "Email Notify", enabled: true },
    ],
    executionSteps: [
      { label: "Review requested", status: "complete" },
      { label: "Waiting for human", status: "running" },
    ],
    history: [
      { label: "Auth Guide review", result: "success", detail: "Approved • 14h 22m" },
      { label: "Webhook Docs review", result: "failed", detail: "Changes requested • 2h 45m" },
    ],
  },
  {
    id: "publisher",
    name: "Publisher",
    description:
      "Deploys documentation to target repositories via pull requests.",
    icon: Send,
    status: "idle",
    activity: "GitHub acme/platform",
    activitySub: "PR #4092 merged",
    performance: "0 Rollbacks",
    performancePercent: 100,
    performanceColor: "bg-emerald-500",
    performanceLabel: "Rollbacks",
    capabilities: ["PR Creation", "Branch Management", "CI Trigger", "Rollback"],
    tools: [
      { name: "GitHub API", enabled: true },
      { name: "CI/CD", enabled: true },
      { name: "Deploy Preview", enabled: true },
    ],
    executionSteps: [
      { label: "Branch created", status: "complete" },
      { label: "PR opened", status: "complete" },
      { label: "CI passed", status: "complete" },
    ],
    history: [
      { label: "Auth Guide publish", result: "success", detail: "PR #4092 merged • 18.4s" },
      { label: "Webhook Docs publish", result: "success", detail: "PR #4089 merged • 15.2s" },
    ],
  },
];

function Route({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" />
    </svg>
  );
}

function Search({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
    </svg>
  );
}

function Pen({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  );
}

function ClipboardCheck({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15a2.25 2.25 0 0 1 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0 1 18 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3 1.5 1.5 3-3.75" />
    </svg>
  );
}

function BarChart3({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
    </svg>
  );
}

function Shield({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
    </svg>
  );
}

function Send({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5" />
    </svg>
  );
}
