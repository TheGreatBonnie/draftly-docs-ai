import { agents } from "./data";
import { Panel } from "./shared";
import { toneClasses, dotClass, type Tone } from "./tone-utils";

export function AgentActivity() {
  return (
    <Panel title="Agent Activity">
      <div className="relative space-y-4 overflow-y-auto scrollbar-hide pr-2">
        <div className="absolute bottom-2 left-1.5 top-2 w-px bg-slate-200 dark:bg-slate-800" />

        {agents.map((agent) => {
          const tone = toneClasses(agent.tone as Tone);
          return (
            <div key={agent.name} className="relative flex gap-3">
              <div
                className={`z-10 h-3 w-3 flex-shrink-0 rounded-full border-2 border-white ${dotClass(agent.tone as Tone)} dark:border-slate-900`}
              />
              <div className="min-w-0 flex-1 pl-3">
                <div className="mb-0.5 flex items-baseline justify-between gap-2">
                  <div className="truncate text-xs font-semibold">
                    {agent.name}
                  </div>
                  <div
                    className={`whitespace-nowrap text-[10px] font-medium ${tone.text}`}>
                    {agent.status}
                  </div>
                </div>
                <div className="mb-1 truncate text-xs text-slate-500">
                  {agent.task}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  {agent.time}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
