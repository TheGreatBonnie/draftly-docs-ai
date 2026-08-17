import { Panel, LegendDot } from "./shared";
import { barClass, type Tone } from "./tone-utils";

export function DocumentationHealth() {
  const metrics = [
    ["Freshness", 94, "green"],
    ["Grounding", 97, "green"],
    ["Completeness", 91, "amber"],
    ["Consistency", 96, "green"],
  ] as const;

  return (
    <Panel title="Documentation Health" action="">
      <div className="mb-6 flex justify-end">
        <select className="rounded border border-slate-200 bg-slate-50 py-1 pl-2 pr-6 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <option>This week</option>
        </select>
      </div>

      <div className="flex flex-col items-center gap-7 md:flex-row">
        <div className="w-full flex-1 space-y-4">
          {metrics.map(([label, value, tone]) => (
            <ProgressMetric
              key={label}
              label={label}
              value={value}
              tone={tone}
            />
          ))}
        </div>

        <StatusDonut />
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-4 border-t border-slate-100 pt-4 text-[10px] uppercase tracking-wide text-slate-500 dark:border-slate-800">
        <LegendDot tone="green" label="128 Current" />
        <LegendDot tone="amber" label="9 Approaching" />
        <LegendDot tone="red" label="5 Stale" />
      </div>
    </Panel>
  );
}

function ProgressMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: Tone;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {label}
        </span>
        <span className="font-mono font-medium">{value}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-1.5 rounded-full ${barClass(tone)}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function StatusDonut() {
  return (
    <div className="relative h-32 w-32 flex-shrink-0">
      <svg className="-rotate-90" viewBox="0 0 36 36">
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="transparent"
          stroke="#f1f5f9"
          strokeWidth="4"
        />
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="transparent"
          stroke="#10b981"
          strokeDasharray="90 10"
          strokeWidth="4"
        />
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="transparent"
          stroke="#f59e0b"
          strokeDasharray="6 94"
          strokeDashoffset="-90"
          strokeWidth="4"
        />
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="transparent"
          stroke="#ef4444"
          strokeDasharray="4 96"
          strokeDashoffset="-96"
          strokeWidth="4"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-semibold">142</span>
        <span className="mt-1 text-center text-[10px] leading-tight text-slate-500">
          Total documents
        </span>
      </div>
    </div>
  );
}
