import { useMemo } from "react";
import { signals } from "./data";
import { EmptyState, Panel } from "./shared";

export function RecentSignals({ query }: { query: string }) {
  const filtered = useMemo(
    () =>
      signals.filter((signal) =>
        `${signal.source} ${signal.title} ${signal.detail}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query],
  );

  return (
    <Panel title="Recent Signals">
      <div className="scrollbar-hide max-h-[400px] space-y-4 overflow-y-auto pr-1">
        {filtered.map((signal) => {
          const Icon = signal.icon;
          return (
            <div key={`${signal.source}-${signal.time}`} className="flex gap-3">
              <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex items-baseline justify-between gap-2">
                  <div className="truncate text-xs font-semibold">
                    {signal.source}
                  </div>
                  <div className="whitespace-nowrap font-mono text-[10px] text-slate-500">
                    {signal.time}
                  </div>
                </div>
                <div className="truncate text-sm font-medium">
                  {signal.title}
                </div>
                {signal.detail && (
                  <div className="truncate text-xs text-slate-500">
                    {signal.detail}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <EmptyState text="No signals match your search." />
        )}
      </div>
    </Panel>
  );
}
