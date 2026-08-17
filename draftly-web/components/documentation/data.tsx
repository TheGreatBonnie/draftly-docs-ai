import type { ComponentType } from "react";

export type DocStatus = "published" | "needs-review" | "needs-verification" | "stale";

export interface DocRow {
  id: string;
  slug: string;
  name: string;
  status: DocStatus;
  statusLabel: string;
  lastUpdated: string;
  source: string;
  sourceIcon: ComponentType<{ className?: string }>;
  highlight?: "error" | "warning";
}

export const docRows: DocRow[] = [
  {
    id: "1",
    slug: "authentication-guide",
    name: "Authentication Guide",
    status: "published",
    statusLabel: "Published",
    lastUpdated: "2m ago",
    source: "PR #482",
    sourceIcon: GitHub,
  },
  {
    id: "2",
    slug: "api-key-migration-guide",
    name: "API Key Migration Guide",
    status: "needs-review",
    statusLabel: "Needs Review",
    lastUpdated: "18m ago",
    source: "PR #471",
    sourceIcon: GitHub,
    highlight: "error",
  },
  {
    id: "3",
    slug: "webhook-authentication",
    name: "Webhook Authentication",
    status: "needs-verification",
    statusLabel: "Needs Verification",
    lastUpdated: "3d ago",
    source: "Discord",
    sourceIcon: Discord,
    highlight: "warning",
  },
  {
    id: "4",
    slug: "environment-variables-setup",
    name: "Environment Variables Setup",
    status: "published",
    statusLabel: "Published",
    lastUpdated: "5d ago",
    source: "Confluence",
    sourceIcon: Confluence,
  },
  {
    id: "5",
    slug: "oauth-20-integration",
    name: "OAuth 2.0 Integration",
    status: "published",
    statusLabel: "Published",
    lastUpdated: "1w ago",
    source: "PR #465",
    sourceIcon: GitHub,
  },
  {
    id: "6",
    slug: "rate-limiting-best-practices",
    name: "Rate Limiting Best Practices",
    status: "needs-verification",
    statusLabel: "Needs Verification",
    lastUpdated: "1w ago",
    source: "Notion",
    sourceIcon: Notion,
  },
  {
    id: "7",
    slug: "database-schema-reference",
    name: "Database Schema Reference",
    status: "published",
    statusLabel: "Published",
    lastUpdated: "2w ago",
    source: "PR #451",
    sourceIcon: GitHub,
  },
  {
    id: "8",
    slug: "deployment-checklist",
    name: "Deployment Checklist",
    status: "stale",
    statusLabel: "Stale",
    lastUpdated: "3w ago",
    source: "Confluence",
    sourceIcon: Confluence,
    highlight: "warning",
  },
];

function GitHub({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function Discord({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M13.545 2.907a13.2 13.2 0 0 0-3.257-1.011.05.05 0 0 0-.052.025c-.141.25-.297.577-.406.833a12.2 12.2 0 0 0-3.658 0 8.258 8.258 0 0 0-.412-.833.052.052 0 0 0-.052-.025c-1.125.194-2.22.534-3.257 1.011a.041.041 0 0 0-.021.018C.356 6.024-.213 9.047.066 12.032q.003.022.021.037a13.276 13.276 0 0 0 3.995 2.02.05.05 0 0 0 .056-.019q.463-.63.818-1.329a.05.05 0 0 0-.01-.059.051.051 0 0 0-.018-.011 8.835 8.835 0 0 1-1.248-.595.05.05 0 0 1-.02-.066.051.051 0 0 1 .015-.019q.127-.095.248-.195a.05.05 0 0 1 .051-.007c2.619 1.196 5.454 1.196 8.041 0a.052.052 0 0 1 .053.007q.121.1.248.195a.051.051 0 0 1-.004.085 8.254 8.254 0 0 1-1.249.594.05.05 0 0 0-.03.03.052.052 0 0 0 .003.041c.24.465.515.909.817 1.329a.05.05 0 0 0 .056.019 13.228 13.228 0 0 0 4.001-2.02.049.049 0 0 0 .021-.037c.334-3.451-.559-6.449-2.366-9.106a.034.034 0 0 0-.02-.019m-8.198 7.307c-.789 0-1.438-.724-1.438-1.612s.637-1.613 1.438-1.613c.807 0 1.45.73 1.438 1.613 0 .888-.637 1.612-1.438 1.612m5.316 0c-.788 0-1.438-.724-1.438-1.612s.637-1.613 1.438-1.613c.807 0 1.451.73 1.438 1.613 0 .888-.633 1.612-1.438 1.612z" />
    </svg>
  );
}

function Confluence({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M2.72 3.447A3.822 3.822 0 0 1 5.744 2.24c1.1-.14 2.14.33 2.89 1.12l.008.009 4.17 5.86-1.7 1.2-4.2-5.78a1.35 1.35 0 0 0-1.1-.58 1.37 1.37 0 0 0-.88.34L2.26 7.78l1.82 1.23.008-.008.008.009 1.22-1.72a.46.46 0 0 1 .37-.2.47.47 0 0 1 .37.17l4.18 5.77-1.7 1.2-4.2-5.77A1.35 1.35 0 0 0 3.68 8.5a1.37 1.37 0 0 0-.88.34L1.22 11.1l1.82 1.23.008-.008 1.5-2.12.008.01 1.7-1.2.008.01 4.17 5.86-1.7 1.2-4.2-5.77a1.35 1.35 0 0 0-1.1-.58 1.37 1.37 0 0 0-.88.34L.2 13.66l1.82 1.23.008-.008c.65-.91 1.63-1.44 2.67-1.44.86 0 1.67.38 2.2 1.03l.008.009 4.17 5.86-1.7 1.2-4.2-5.77a3.82 3.82 0 0 1-2.89-1.12A3.82 3.82 0 0 1 .04 13.12a3.82 3.82 0 0 1 2.68-1.12c.86 0 1.67.38 2.2 1.03l.008.009 4.17 5.86-1.7 1.2-4.2-5.77a1.35 1.35 0 0 0-1.1-.58 1.37 1.37 0 0 0-.88.34L.2 18.22l1.82 1.23.008-.008c.65-.91 1.63-1.44 2.67-1.44.86 0 1.67.38 2.2 1.03l.008.009 4.17 5.86-1.7 1.2-4.2-5.77a3.82 3.82 0 0 1-2.89-1.12A3.82 3.82 0 0 1 .04 20.68a3.82 3.82 0 0 1 2.68-1.12" />
    </svg>
  );
}

function Notion({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M2.2 5.5v9.3c0 .3.2.5.5.5h1.8V9.5c0-.3.2-.5.5-.5h3.5c.3 0 .5.2.5.5v5.3h1.8c.3 0 .5-.2.5-.5V5.5c0-.3-.2-.5-.5-.5h-1.8v4.5c0 .3-.2.5-.5.5H5.5c-.3 0-.5-.2-.5-.5V5H2.7c-.3 0-.5.2-.5.5zm11.8-4H12V.5c0-.3-.2-.5-.5-.5H2.5C2.2 0 2 .2 2 .5v1h12c.3 0 .5.2.5.5v.5z" />
    </svg>
  );
}
