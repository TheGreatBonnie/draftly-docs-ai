import { type Tone, dotClass } from "./tone-utils";

export function Panel({
  title,
  children,
  action = "View all",
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  action?: string;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </h2>
        {action && (
          <a
            href="#"
            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">
            {action}
          </a>
        )}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700">
      {text}
    </div>
  );
}

export function LegendDot({ tone, label }: { tone: Tone; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${dotClass(tone)}`} />
      {label}
    </div>
  );
}
