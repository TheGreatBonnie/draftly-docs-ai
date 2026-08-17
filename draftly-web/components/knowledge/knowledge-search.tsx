"use client";

import { useState } from "react";
import { Search } from "lucide-react";

const suggestions = ["OAuth", "API authentication", "SDK migration"];

export function KnowledgeSearch() {
  const [query, setQuery] = useState("");

  return (
    <div className="mb-6 rounded border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search project knowledge..."
          className="w-full rounded border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>
      <div className="flex items-center gap-2 text-[13px]">
        <span className="text-slate-500">Suggested:</span>
        {suggestions.map((s) => (
          <button
            key={s}
            className="rounded border border-slate-200 bg-slate-100 px-2 py-1 text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
