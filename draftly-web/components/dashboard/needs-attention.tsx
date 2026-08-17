import { CircleAlert, CircleHelp, Inbox } from "lucide-react";
import { attention } from "./data";
import { Panel } from "./shared";
import { toneClasses, type Tone } from "./tone-utils";

export function NeedsAttention() {
  return (
    <Panel title="Needs Your Attention" action="View all (7)">
      <div className="space-y-3">
        {attention.map((item) => {
          const tone = toneClasses(item.tone as Tone);
          const Icon =
            item.tone === "purple"
              ? CircleHelp
              : item.tone === "red"
                ? CircleAlert
                : Inbox;

          return (
            <div
              key={item.title}
              className={`flex items-center gap-4 rounded-lg border p-3 ${tone.surface} ${tone.border}`}>
              <div
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${tone.soft} ${tone.text}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`mb-0.5 text-[10px] font-semibold uppercase tracking-wider ${tone.text}`}>
                  {item.type}
                </div>
                <div className="truncate text-sm font-semibold">
                  {item.title}
                </div>
                <div className="mt-0.5 truncate text-xs text-slate-500">
                  {item.detail}
                </div>
              </div>
              <button className="rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
                {item.action}
              </button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
