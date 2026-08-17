import { pulseMetrics } from "./data";
import { Panel } from "./shared";
import { toneClasses, type Tone } from "./tone-utils";

export function SystemPulse() {
  return (
    <Panel title="System Pulse">
      <div className="grid grid-cols-2 gap-y-6 divide-x divide-slate-100 sm:grid-cols-3 lg:grid-cols-6 dark:divide-slate-800">
        {pulseMetrics.map((metric, index) => {
          const Icon = metric.icon;
          const tone = toneClasses(metric.tone);
          return (
            <div key={metric.label} className={`px-3 ${index % 2 ? "" : ""}`}>
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded ${tone.soft} ${tone.text}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                {metric.label}
              </div>
              <div className="mb-1 text-xl font-semibold">{metric.value}</div>
              <div className={`mb-3 font-mono text-xs ${tone.text}`}>
                {metric.meta}
              </div>
              <Sparkline tone={metric.tone} />
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Sparkline({ tone = "green" }: { tone?: Tone }) {
  const stroke = {
    green: "#10b981",
    blue: "#3b82f6",
    amber: "#f59e0b",
    purple: "#a855f7",
    red: "#ef4444",
    slate: "#94a3b8",
  }[tone];

  return (
    <svg
      className="h-8 w-full"
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      aria-hidden="true">
      <path
        d="M0,15 Q15,5 25,10 T50,15 T75,5 T100,9"
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}
