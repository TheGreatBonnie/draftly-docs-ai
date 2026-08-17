import { activity } from "./data";
import { Panel } from "./shared";
import { dotClass } from "./tone-utils";

export function SystemActivity() {
  return (
    <Panel title="System Activity">
      <div className="relative space-y-1">
        <div className="absolute bottom-2 left-[49px] top-2 w-px bg-slate-100 dark:bg-slate-800" />

        {activity.map(([time, prefix, emphasis, category, tone]) => (
          <div
            key={`${time}-${emphasis}`}
            className="group relative z-10 flex items-start gap-4 py-1.5">
            <div className="w-12 flex-shrink-0 pt-0.5 font-mono text-xs text-slate-400">
              {time}
            </div>
            <div className="relative flex-shrink-0 pt-1.5">
              <div
                className={`h-2 w-2 rounded-full border border-white ${dotClass(tone)} dark:border-slate-900`}
              />
            </div>
            <div className="min-w-0 flex-1 text-sm text-slate-700 dark:text-slate-300">
              {prefix}{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {emphasis}
              </span>
            </div>
            <div className="hidden rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500 group-hover:block dark:bg-slate-800">
              {category}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
