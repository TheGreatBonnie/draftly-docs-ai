import { GitBranch, MessageSquare, Headphones } from "lucide-react";

export type StageName = "Planner" | "Researcher" | "Writer" | "Fact Checker" | "Reviewer";

export type WorkflowStatus = "running" | "waiting" | "failed" | "queued" | "completed";

export type StageStatus = "done" | "running" | "waiting" | "failed" | "queued";

export interface WorkflowRow {
  id: string;
  title: string;
  targetDoc: string;
  triggerIcon: "commit" | "chat" | "support";
  triggerLabel: string;
  currentStage: StageName;
  currentStageColor: "blue" | "amber" | "red" | "slate";
  stages: StageStatus[];
  status: WorkflowStatus;
  time: string;
}

export const statusTabs = [
  { label: "Running", count: 4, color: "blue" },
  { label: "Waiting for Review", count: 3, color: "amber" },
  { label: "Queued", count: 7, color: "slate" },
  { label: "Failed", count: 2, color: "red" },
  { label: "Completed", count: 124, color: "green" },
] as const;

export const workflowRows: WorkflowRow[] = [
  {
    id: "1",
    title: "OAuth Documentation Update",
    targetDoc: "Authentication Guide",
    triggerIcon: "commit",
    triggerLabel: "PR #482",
    currentStage: "Researcher",
    currentStageColor: "blue",
    stages: ["done", "running", "queued", "queued", "queued"],
    status: "running",
    time: "18.4s",
  },
  {
    id: "2",
    title: "API Key Migration",
    targetDoc: "API Key Migration Guide",
    triggerIcon: "chat",
    triggerLabel: "#engineering",
    currentStage: "Reviewer",
    currentStageColor: "amber",
    stages: ["done", "done", "done", "done", "waiting"],
    status: "waiting",
    time: "2m 45s",
  },
  {
    id: "3",
    title: "Webhook Documentation",
    targetDoc: "Webhook Guide",
    triggerIcon: "support",
    triggerLabel: "#support",
    currentStage: "Fact Checker",
    currentStageColor: "red",
    stages: ["done", "done", "done", "failed", "queued"],
    status: "failed",
    time: "1m 12s",
  },
];

export const triggerIcons = {
  commit: GitBranch,
  chat: MessageSquare,
  support: Headphones,
} as const;
