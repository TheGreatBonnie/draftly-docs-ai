import { FileText, Loader2, Search } from "lucide-react";

export function WorkflowSummary() {
  return (
    <section className="flex flex-wrap divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
      <SummaryCell label="Status">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
          <Loader2 className="h-4 w-4 text-blue-600" />
          Running
        </span>
      </SummaryCell>

      <SummaryCell label="Current Stage" highlight>
        <span className="flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400">
          <Search className="h-4 w-4" />
          Researcher
        </span>
      </SummaryCell>

      <SummaryCell label="Started">
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          09:42:18 UTC
        </span>
      </SummaryCell>

      <SummaryCell label="Elapsed">
        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
          18.4s
        </span>
      </SummaryCell>

      <SummaryCell label="Target Document">
        <a
          href="#"
          className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline dark:text-blue-400">
          <FileText className="h-4 w-4" />
          Authentication Guide
        </a>
      </SummaryCell>
    </section>
  );
}

function SummaryCell({
  label,
  children,
  highlight = false,
}: {
  label: string;
  children: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex min-w-[150px] flex-1 flex-col gap-1 px-4 py-3 ${
        highlight ? "bg-blue-50/50 dark:bg-blue-950/10" : ""
      }`}>
      <span className="text-xs text-slate-500">{label}</span>
      {children}
    </div>
  );
}
