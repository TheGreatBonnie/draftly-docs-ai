import { Code, FileCode, MessageSquare, ExternalLink } from "lucide-react";
import { evidenceItems, type EvidenceItem } from "./detail-data";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  code: Code,
  api: FileCode,
  forum: MessageSquare,
};

export function EvidenceCollected() {
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Evidence Collected
        </h2>
      </div>

      <div className="flex flex-col gap-1 p-2">
        {evidenceItems.map((item) => (
          <EvidenceRow key={item.label} item={item} />
        ))}
      </div>
    </section>
  );
}

function EvidenceRow({ item }: { item: EvidenceItem }) {
  const Icon = iconMap[item.icon] ?? Code;

  return (
    <a
      href={item.href}
      className="group flex items-center gap-2 rounded-md border border-transparent p-2 transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/50">
      <Icon className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="flex-1 truncate text-sm text-slate-700 dark:text-slate-300">
        {item.label}
      </span>
      <ExternalLink className="h-3.5 w-3.5 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  );
}
