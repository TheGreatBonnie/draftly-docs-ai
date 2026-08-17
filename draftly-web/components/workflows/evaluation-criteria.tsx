import { Clock } from "lucide-react";
import { evaluationCriteria } from "./detail-data";

export function EvaluationCriteria() {
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Evaluation Criteria
        </h2>
      </div>

      <div className="flex flex-col gap-3 p-4">
        {evaluationCriteria.map((criterion, i) => (
          <div key={criterion.name}>
            <div
              className={`flex items-center justify-between ${
                criterion.pending ? "opacity-50" : ""
              }`}>
              <span
                className={`text-sm ${
                  i === evaluationCriteria.length - 1
                    ? "font-medium text-slate-900 dark:text-slate-100"
                    : "text-slate-700 dark:text-slate-300"
                }`}>
                {criterion.name}
              </span>
              {i === evaluationCriteria.length - 1 ? (
                <Clock className="h-4 w-4 text-slate-400" />
              ) : (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {criterion.status}
                </span>
              )}
            </div>
            {i < evaluationCriteria.length - 1 && (
              <hr className="my-2 border-slate-200 dark:border-slate-800" />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
