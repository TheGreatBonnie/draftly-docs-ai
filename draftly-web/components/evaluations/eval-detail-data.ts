import type { EvalStatus } from "./data";

export interface DimensionDetail {
  name: string;
  score: number;
  variant: "success" | "warning" | "danger";
  claims?: number;
  supported?: number;
  uncertain?: number;
  description?: string;
  warningNote?: {
    title: string;
    detail: string;
  };
}

export interface Iteration {
  number: number;
  status: EvalStatus;
  statusLabel: string;
  consistency: number;
  time: string;
  current?: boolean;
  summary: string;
  agentNote?: string;
}

export interface EvidenceSource {
  name: string;
  type: "PRIMARY" | "AUTH" | "SUPP";
}

export interface TraceStep {
  time: string;
  message: string;
  variant: "default" | "warning" | "brand";
}

export interface EvalDetail {
  id: string;
  title: string;
  status: EvalStatus;
  statusLabel: string;
  evalVersion: string;
  passedChecks: number;
  totalChecks: number;
  warningCount: number;
  failureCount: number;
  target: string;
  evidenceSet: string;
  criteriaProfile: string;
  dataset: string;
  dimensions: DimensionDetail[];
  iterations: Iteration[];
  evidenceSources: EvidenceSource[];
  trace: TraceStep[];
}

export const evalDetails: Record<string, EvalDetail> = {
  "1": {
    id: "1",
    title: "OAuth Documentation Evaluation",
    status: "warning",
    statusLabel: "Passed with Warnings",
    evalVersion: "Eval_v3.2",
    passedChecks: 12,
    totalChecks: 12,
    warningCount: 2,
    failureCount: 0,
    target: "Document v18",
    evidenceSet: "3 sources",
    criteriaProfile: "7 criteria definitions",
    dataset: "Dataset v3",
    dimensions: [
      {
        name: "Faithfulness",
        score: 96,
        variant: "success",
        claims: 24,
        supported: 23,
        uncertain: 1,
      },
      {
        name: "Completeness",
        score: 98,
        variant: "success",
        description:
          "Covered 14/15 required topics defined in criteria.",
      },
      {
        name: "Consistency",
        score: 94,
        variant: "warning",
        warningNote: {
          title: "1 Terminology Mismatch Found",
          detail:
            'The document uses `API token` while the current API reference uses `API key` in the Migration section.',
        },
      },
      {
        name: "Grounding",
        score: 97,
        variant: "success",
        description:
          "22 claims verified against authoritative sources without hallucination.",
      },
    ],
    iterations: [
      {
        number: 1,
        status: "failed",
        statusLabel: "Failed",
        consistency: 78,
        time: "09:38:12",
        summary: "Deprecated terminology detected across 4 sections.",
        agentNote:
          "Writer agent automatically updated terminology based on feedback.",
      },
      {
        number: 2,
        status: "warning",
        statusLabel: "Passed w/ Warnings",
        consistency: 94,
        time: "09:42:37",
        current: true,
        summary:
          "Significant improvement. 1 minor terminology warning remaining.",
      },
    ],
    evidenceSources: [
      { name: "OAuth API Spec", type: "PRIMARY" },
      { name: "GitHub PR #482", type: "AUTH" },
      { name: "Slack #engineering", type: "SUPP" },
    ],
    trace: [
      { time: "09:42:21", message: "Evaluation started", variant: "default" },
      {
        time: "09:42:24",
        message: "Loaded evidence set (3 sources)",
        variant: "default",
      },
      {
        time: "09:42:26",
        message: "Running Faithfulness checks...",
        variant: "default",
      },
      {
        time: "09:42:31",
        message: "Completeness checks completed",
        variant: "default",
      },
      {
        time: "09:42:34",
        message: "Consistency warning generated",
        variant: "warning",
      },
      {
        time: "09:42:37",
        message: "Evaluation completed",
        variant: "brand",
      },
    ],
  },
};
