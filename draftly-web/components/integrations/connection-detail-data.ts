export type ConnectionStatus = "healthy" | "degraded";

export interface HealthItem {
  label: string;
  status: ConnectionStatus;
}

export interface RepoSource {
  name: string;
  status: string;
  events: number;
  purpose: string;
}

export interface RecentEvent {
  time: string;
  type: "merge" | "release" | "issue";
  label: string;
  ref: string;
  workflow: string;
}

export interface Workflow {
  name: string;
  description: string;
}

export interface ChannelMapping {
  channel: string;
  route: string;
  status: "healthy" | "error";
}

export interface ActivityItem {
  type: "error" | "success" | "info";
  message: string;
  time: string;
  detail: string;
}

export interface Channel {
  name: string;
  status: "active" | "muted";
  events: number;
  lastSignal: string;
}

export interface AgentAccess {
  name: string;
  description: string;
  color: string;
  icon: string;
}

export const githubData = {
  title: "GitHub Integration",
  scope: "RelayOps Organization",
  status: "connected" as const,
  health: [
    { label: "Authorization", status: "healthy" as const },
    { label: "Webhook", status: "healthy" as const },
    { label: "Sync Status", status: "healthy" as const },
  ] satisfies HealthItem[],
  activity: { eventsToday: 142, lastEvent: "2m ago" },
  sources: [
    { name: "relayops", status: "Enabled", events: 86, purpose: "Core Infrastructure" },
    { name: "documentation", status: "Enabled", events: 14, purpose: "Public Docs" },
    { name: "sdk", status: "Enabled", events: 42, purpose: "Developer SDKs" },
  ] satisfies RepoSource[],
  events: [
    { time: "2m ago", type: "merge" as const, label: "Pull Request merged", ref: "relayops#482", workflow: "OAuth Documentation Workflow" },
    { time: "7m ago", type: "release" as const, label: "Release published", ref: "v2.8", workflow: "Release Documentation Workflow" },
    { time: "13m ago", type: "issue" as const, label: "Issue opened", ref: "sdk#193", workflow: "Inbox Signal" },
  ] satisfies RecentEvent[],
  workflows: [
    { name: "OAuth Documentation Update", description: "Triggered by PR merges in core repo." },
    { name: "API Migration Documentation", description: "Triggered by schema changes." },
    { name: "Release Documentation", description: "Triggered by tag releases." },
  ] satisfies Workflow[],
};

export const discordData = {
  title: "Discord Integration",
  scope: "RelayOps Community",
  status: "degraded" as const,
  warningTitle: "Bot permissions changed",
  warningMessage:
    'Bot cannot access <code class="font-mono text-xs bg-slate-100 px-1 py-0.5 border border-slate-200 rounded dark:bg-slate-800 dark:border-slate-700">#dev-chat</code>. Update permissions in Discord Server Settings to resume normal operations.',
  health: {
    status: "Degraded",
    server: "RelayOps",
    lastSync: "3h ago",
    latency: "42ms",
  },
  botConfig: {
    name: "Draftly Relay",
    appId: "11504938291048293",
    tokenStatus: "Active (Rotated 14d ago)",
    permissions: ["Read Messages", "Send Messages", "Manage Webhooks"],
  },
  channelMapping: [
    { channel: "general", route: "/inbox/community", status: "healthy" as const },
    { channel: "dev-chat", route: "/workflows/engineering", status: "error" as const },
    { channel: "feedback", route: "/reviews/incoming", status: "healthy" as const },
  ] satisfies ChannelMapping[],
  activity: [
    { type: "error" as const, message: 'Permission Error while attempting to read from #dev-chat', time: "10 mins ago", detail: "Discord API (403 Forbidden)" },
    { type: "success" as const, message: 'Message routed from #general to /inbox/community', time: "45 mins ago", detail: "Signal ID: req_98x72p" },
    { type: "success" as const, message: 'Message routed from #feedback to /reviews/incoming', time: "2 hours ago", detail: "Signal ID: req_42b91m" },
    { type: "info" as const, message: "Health check completed successfully", time: "3 hours ago", detail: "System" },
  ] satisfies ActivityItem[],
};

export const slackData = {
  title: "Slack Integration",
  scope: "RelayOps Workspace",
  status: "connected" as const,
  stats: { channels: 5, eventsToday: 38, lastEvent: "7m ago" },
  health: {
    status: "Healthy",
    authMethod: "OAuth 2.0",
    scopes: ["channels:history", "groups:history", "users:read"],
  },
  agents: [
    { name: "Researcher", description: "Full read access", color: "blue", icon: "search" },
    { name: "Documentation Agent", description: "Read #engineering only", color: "cyan", icon: "description" },
  ] satisfies AgentAccess[],
  channels: [
    { name: "#engineering", status: "active" as const, events: 1204, lastSignal: "12m ago" },
    { name: "#product", status: "active" as const, events: 432, lastSignal: "1h ago" },
    { name: "#support", status: "active" as const, events: 89, lastSignal: "4h ago" },
    { name: "#announcements", status: "muted" as const, events: 12, lastSignal: "2d ago" },
  ] satisfies Channel[],
  eventStream: [
    { time: "14:32:01 UTC", tag: "[SIGNAL]", channel: "#engineering", message: "API migration discussed; keyword match 'v2 transition'" },
    { time: "14:28:45 UTC", tag: "[HEARTBEAT]", channel: "system", message: "Connection verified. Latency: 42ms" },
    { time: "14:15:22 UTC", tag: "[SIGNAL]", channel: "#product", message: "New feature spec linked by UserID:U87439" },
    { time: "13:50:11 UTC", tag: "[FILTER]", channel: "#support", message: "Message ignored; did not match priority criteria." },
    { time: "13:42:05 UTC", tag: "[SIGNAL]", channel: "#engineering", message: "Deployment success notification detected. Triggering Agent: Documentation Agent" },
  ],
};
