import { Panel } from "./shared";
import { barClass, badgeClass, type Tone } from "./tone-utils";

export function QualityGates() {
  return (
    <Panel title="Quality Gates" action="">
      <div className="grid gap-4 md:grid-cols-2">
        <GateCard
          title="Evaluations"
          items={[
            ["12", "Passed", "green"],
            ["2", "Warnings", "amber"],
            ["1", "Failed", "red"],
          ]}
          bars={[60, 40, 80, 50, 30, 70, 20, 90, 40, 60]}
        />
        <GateCard
          title="Reviews"
          items={[
            ["4", "Awaiting review", "purple"],
            ["8", "Approved", "green"],
            ["1", "Changes req", "amber"],
          ]}
          bars={[80, 50, 30, 70, 90, 40, 20, 60, 50, 80]}
        />
      </div>
    </Panel>
  );
}

function GateCard({
  title,
  items,
  bars,
}: {
  title: string;
  items: readonly (readonly [string, string, Tone])[];
  bars: number[];
}) {
  return (
    <div className="flex min-h-[210px] flex-col rounded border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {title}
        </div>
        <a
          href="#"
          className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400">
          View all
        </a>
      </div>

      <div className="mb-4 flex-1 space-y-2">
        {items.map(([count, label, tone]) => (
          <div
            key={label}
            className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${badgeClass(tone)}`}>
              {count}
            </span>
            {label}
          </div>
        ))}
      </div>

      <div className="flex h-10 items-end gap-1 opacity-70">
        {bars.map((height, index) => (
          <div
            key={index}
            className={`w-full rounded-t-sm ${barClass(index === 4 || index === 8 ? "amber" : index === 6 ? "red" : "green")}`}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </div>
  );
}
