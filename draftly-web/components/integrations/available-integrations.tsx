"use client";

import type { AvailableIntegration } from "./data";

function IntegrationCard({ integration }: { integration: AvailableIntegration }) {
  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between">
        <div className="flex h-8 w-8 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          {integration.icon}
        </div>
        <button className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">
          {integration.connected ? "Connected" : "Connect"}
        </button>
      </div>
      <h4 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{integration.name}</h4>
      <p className="flex-1 text-sm text-slate-500">{integration.description}</p>
    </div>
  );
}

export function AvailableIntegrations({ items }: { items: AvailableIntegration[] }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-medium uppercase tracking-wider text-slate-500">Available Integrations</h3>
      <div className="grid grid-cols-1 gap-1 md:grid-cols-3">
        {items.map((item) => (
          <IntegrationCard key={item.id} integration={item} />
        ))}
      </div>
    </div>
  );
}
