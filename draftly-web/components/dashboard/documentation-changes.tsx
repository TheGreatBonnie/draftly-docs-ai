import { FileText } from "lucide-react";
import { useMemo } from "react";
import { docs } from "./data";
import { EmptyState, Panel } from "./shared";

export function RecentDocumentationChanges({ query }: { query: string }) {
  const filtered = useMemo(
    () =>
      docs.filter((doc) =>
        doc.join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [query],
  );

  return (
    <Panel title="Recent Documentation Changes">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-xs">
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map(([name, change, trigger, time]) => (
              <tr
                key={name}
                className="group hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="w-8 py-3 align-top">
                  <FileText className="h-4 w-4 text-slate-400" />
                </td>
                <td className="py-3 pr-4">
                  <div className="font-semibold">{name}</div>
                </td>
                <td className="py-3 pr-4">
                  <div className="max-w-[260px] truncate text-slate-600 dark:text-slate-300">
                    {change}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {trigger}
                  </div>
                </td>
                <td className="w-20 py-3 text-right font-mono text-slate-400">
                  {time}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <EmptyState text="No documentation changes match your search." />
        )}
      </div>
    </Panel>
  );
}
