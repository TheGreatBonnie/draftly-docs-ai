export interface Dimension {
  name: string;
  value: number;
  variant: "success" | "warning" | "danger";
}

export type EvalStatus = "passed" | "warning" | "failed" | "running";

export interface EvalItem {
  id: string;
  slug: string;
  title: string;
  target: string;
  runId: string;
  time: string;
  status: EvalStatus;
  statusLabel: string;
  dimensions: Dimension[];
  failureReason?: string;
  workflowLink?: string;
}

export interface EvalStat {
  label: string;
  count: number;
  variant: "default" | "success" | "warning" | "danger" | "info";
}

export const evalStats: EvalStat[] = [
  { label: "All Evaluations", count: 48, variant: "default" },
  { label: "Passed", count: 39, variant: "success" },
  { label: "Warnings", count: 5, variant: "warning" },
  { label: "Failed", count: 3, variant: "danger" },
  { label: "Running", count: 1, variant: "info" },
];

export const evalItems: EvalItem[] = [
  {
    id: "1",
    slug: "1",
    title: "OAuth Documentation Evaluation",
    target: "Authentication Guide",
    runId: "RUN-8492",
    time: "2 hrs ago",
    status: "warning",
    statusLabel: "Passed w/ Warnings",
    dimensions: [
      { name: "Faithfulness", value: 96, variant: "success" },
      { name: "Completeness", value: 98, variant: "success" },
      { name: "Consistency", value: 94, variant: "warning" },
    ],
    workflowLink: "OAuth Doc Update",
  },
  {
    id: "2",
    slug: "2",
    title: "API Key Migration",
    target: "API Key Migration Guide",
    runId: "RUN-8491",
    time: "5 hrs ago",
    status: "failed",
    statusLabel: "Failed",
    dimensions: [{ name: "Consistency", value: 78, variant: "danger" }],
    failureReason:
      "Deprecated terminology remains in migration instructions.",
  },
  {
    id: "3",
    slug: "3",
    title: "Release Documentation",
    target: "v2.8 Release Notes",
    runId: "RUN-8490",
    time: "1 day ago",
    status: "passed",
    statusLabel: "Passed",
    dimensions: [
      { name: "Faithfulness", value: 99, variant: "success" },
      { name: "Completeness", value: 100, variant: "success" },
      { name: "Formatting", value: 98, variant: "success" },
    ],
  },
];
