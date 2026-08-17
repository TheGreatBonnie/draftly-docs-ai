export type ReviewPriority = "critical" | "high" | "medium";
export type ReviewScore = "passed" | "warn" | "fail";

export interface ReviewItem {
  id: string;
  slug: string;
  title: string;
  priority: ReviewPriority;
  sourceType: "pr" | "jira";
  sourceLabel: string;
  score: ReviewScore;
  scoreLabel: string;
  scorePercent: number;
}

export const reviewItems: ReviewItem[] = [
  {
    id: "1",
    slug: "1",
    title: "Update OAuth 2.0 Flow Guide",
    priority: "critical",
    sourceType: "pr",
    sourceLabel: "PR #482",
    score: "passed",
    scoreLabel: "Passed",
    scorePercent: 98,
  },
  {
    id: "2",
    slug: "2",
    title: "New Rate Limiting Policies",
    priority: "high",
    sourceType: "pr",
    sourceLabel: "PR #491",
    score: "warn",
    scoreLabel: "Warn",
    scorePercent: 72,
  },
  {
    id: "3",
    slug: "3",
    title: "Deprecate v1 Search Endpoints",
    priority: "medium",
    sourceType: "jira",
    sourceLabel: "Jira ENG-102",
    score: "fail",
    scoreLabel: "Fail",
    scorePercent: 41,
  },
  {
    id: "4",
    slug: "4",
    title: "GraphQL API Migration Guide",
    priority: "medium",
    sourceType: "pr",
    sourceLabel: "PR #502",
    score: "passed",
    scoreLabel: "Passed",
    scorePercent: 94,
  },
  {
    id: "5",
    slug: "5",
    title: "Security Patch: CVE-2024-1234",
    priority: "critical",
    sourceType: "jira",
    sourceLabel: "Jira SEC-88",
    score: "warn",
    scoreLabel: "Warn",
    scorePercent: 81,
  },
  {
    id: "6",
    slug: "6",
    title: "Webhooks Integration Docs",
    priority: "high",
    sourceType: "pr",
    sourceLabel: "PR #515",
    score: "passed",
    scoreLabel: "Passed",
    scorePercent: 100,
  },
  {
    id: "7",
    slug: "7",
    title: "Legacy SDK Retirement Plan",
    priority: "medium",
    sourceType: "jira",
    sourceLabel: "Jira ENG-442",
    score: "fail",
    scoreLabel: "Fail",
    scorePercent: 32,
  },
  {
    id: "8",
    slug: "8",
    title: "Mobile App Deep Linking",
    priority: "high",
    sourceType: "pr",
    sourceLabel: "PR #521",
    score: "warn",
    scoreLabel: "Warn",
    scorePercent: 68,
  },
];

export const reviewStats = {
  pending: 12,
  inReview: 3,
  changesRequired: 4,
};
