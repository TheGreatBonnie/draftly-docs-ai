import type { KnowledgeStatus } from "./data";

export interface SourcePanel {
  type: "primary" | "supporting";
  label: string;
  title: string;
  content: string;
  link?: string;
}

export interface LineageStep {
  label: string;
  sub: string;
  active?: boolean;
  highlight?: boolean;
}

export interface RelationshipGroup {
  heading: string;
  tags: string[];
}

export interface HistoryRow {
  date: string;
  event: string;
  eventVariant: "success" | "info" | "brand" | "warning";
  actor: string;
  details: string;
}

export interface KnowledgeDetail {
  id: string;
  entity: string;
  tag: string;
  description: string;
  status: KnowledgeStatus;
  statusLabel: string;
  lastVerified: string;
  authority: string;
  sources: SourcePanel[];
  lineage: LineageStep[];
  relationships: RelationshipGroup[];
  history: HistoryRow[];
}

export const knowledgeDetails: Record<string, KnowledgeDetail> = {
  "1": {
    id: "1",
    entity: "OAuth callback URLs",
    tag: "API Behavior",
    description:
      '"OAuth applications must use a registered callback URL to ensure secure redirection after authorization."',
    status: "verified",
    statusLabel: "Verified",
    lastVerified: "2 min ago",
    authority: "Tier 1 (Spec)",
    sources: [
      {
        type: "primary",
        label: "Primary Source Evidence",
        title: "OAuth 2.0 Spec RFC 6749",
        content:
          "Section 3.1.2. Redirection Endpoint\n\nThe authorization server MUST require the client to register their redirection endpoint prior to utilizing the authorization endpoint.\n\nThe authorization server MUST verify that the redirection URI to which it will redirect the resource owner matches a registered redirection URI.",
        link: "#",
      },
      {
        type: "supporting",
        label: "Implementation (GitHub)",
        title: "PR #482: Enforce strict callback matching",
        content:
          "Merged by @sec-eng. Adds strict exact-match validation for OAuth callback URLs against the registered application configuration to prevent open redirect vulnerabilities.",
      },
      {
        type: "supporting",
        label: "Context (Slack)",
        title: "#engineering-auth",
        content:
          '"We are rejecting requests where the callback URL includes query parameters not explicitly present in the registered URL. This aligns with strict spec enforcement."',
      },
    ],
    lineage: [
      { label: "API Specification", sub: "Source Material" },
      { label: "OAuth Requirement", sub: "Extracted Claim" },
      { label: "Knowledge Item", sub: "Current Entity", active: true },
      { label: "Authentication Guide", sub: "Consumer Document" },
      { label: "Fact Checker", sub: "Verified status applied", highlight: true },
    ],
    relationships: [
      {
        heading: "Used By",
        tags: ["Authentication Guide", "OAuth Docs Workflow", "Researcher Agent"],
      },
      {
        heading: "Related Entities",
        tags: ["OAuth", "Callback URLs", "API Authentication"],
      },
    ],
    history: [
      {
        date: "2 min ago",
        event: "Verified",
        eventVariant: "success",
        actor: "FactChecker Agent",
        details: "Re-verified against RFC 6749 and latest PRs.",
      },
      {
        date: "Oct 12, 14:30",
        event: "Updated",
        eventVariant: "info",
        actor: "sys_admin",
        details: "Added GitHub PR #482 as authoritative implementation source.",
      },
      {
        date: "Oct 10, 09:15",
        event: "Created",
        eventVariant: "brand",
        actor: "Extraction Engine",
        details: "Initial extraction from OAuth Documentation V2.",
      },
    ],
  },
  "2": {
    id: "2",
    entity: "API key deprecation",
    tag: "Auth Policy",
    description:
      '"API keys are deprecated in v2.8 and should be replaced with OAuth."',
    status: "verified",
    statusLabel: "Verified",
    lastVerified: "4 hrs ago",
    authority: "Tier 2 (Release Notes)",
    sources: [
      {
        type: "primary",
        label: "Primary Source Evidence",
        title: "Draftly v2.8 Release Notes",
        content:
          "BREAKING: API key authentication is officially deprecated. All existing API keys will continue to work until v3.0 release. Developers should migrate to OAuth 2.0 with PKCE for server-to-server integrations, or the Authorization Code flow for user-facing applications.",
        link: "#",
      },
      {
        type: "supporting",
        label: "Implementation (GitHub)",
        title: "PR #471: Deprecation warning middleware",
        content:
          "Adds runtime deprecation warnings in response headers for all API key authenticated requests. X-Deprecation-Warning header added.",
      },
      {
        type: "supporting",
        label: "Context (Discord)",
        title: "#api-announcements",
        content:
          '"Migration guide is live at /docs/migrate-oauth. Please start migrating your integrations before v3.0 drops."',
      },
    ],
    lineage: [
      { label: "Release Notes v2.8", sub: "Source Material" },
      { label: "Deprecation Policy", sub: "Extracted Claim" },
      { label: "Knowledge Item", sub: "Current Entity", active: true },
      { label: "Migration Guide", sub: "Consumer Document" },
      { label: "Fact Checker", sub: "Verified status applied", highlight: true },
    ],
    relationships: [
      {
        heading: "Used By",
        tags: ["Migration Guide", "Developer Onboarding"],
      },
      {
        heading: "Related Entities",
        tags: ["OAuth callback URLs", "API Authentication", "v2.8 Release"],
      },
    ],
    history: [
      {
        date: "4 hrs ago",
        event: "Verified",
        eventVariant: "success",
        actor: "FactChecker Agent",
        details: "Re-verified against release notes and GitHub PRs.",
      },
      {
        date: "Oct 8, 11:00",
        event: "Created",
        eventVariant: "brand",
        actor: "Extraction Engine",
        details: "Initial extraction from v2.8 release notes.",
      },
    ],
  },
  "3": {
    id: "3",
    entity: "Webhook retry behavior",
    tag: "Delivery",
    description:
      '"Webhook delivery retries occur with exponential backoff."',
    status: "needs-verification",
    statusLabel: "Needs Verification",
    lastVerified: "Yesterday",
    authority: "Tier 3 (Community)",
    sources: [
      {
        type: "primary",
        label: "Primary Source Evidence",
        title: "Discord #support thread",
        content:
          '"Webhook delivery retries occur with exponential backoff: 1 min, 5 min, 30 min, 2 hr, 24 hr. After 5 failed attempts the webhook is flagged."',
      },
      {
        type: "supporting",
        label: "Implementation (GitHub)",
        title: "PR #312: Retry queue implementation",
        content:
          "Implements exponential backoff retry queue for failed webhook deliveries. Includes webhook health monitoring and owner alerts.",
      },
    ],
    lineage: [
      { label: "Discord #support", sub: "Source Material" },
      { label: "Webhook Behavior", sub: "Extracted Claim" },
      { label: "Knowledge Item", sub: "Current Entity", active: true },
      { label: "Webhook Docs", sub: "Consumer Document" },
    ],
    relationships: [
      {
        heading: "Used By",
        tags: ["Webhook Docs", "Integration Guide"],
      },
      {
        heading: "Related Entities",
        tags: ["Webhook Configuration", "Event Delivery"],
      },
    ],
    history: [
      {
        date: "Yesterday",
        event: "Verification Requested",
        eventVariant: "warning",
        actor: "alex.morgan",
        details: "Awaiting cross-reference with source code.",
      },
      {
        date: "3 days ago",
        event: "Created",
        eventVariant: "brand",
        actor: "Extraction Engine",
        details: "Extracted from Discord #support conversation.",
      },
    ],
  },
};
