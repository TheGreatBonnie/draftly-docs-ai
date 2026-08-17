"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";

function getInitialDark(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("darkMode") === "true";
}

export function ConnectionDetail({
  title,
  subtitle,
  statusBadge,
  headerActions,
  tabs,
  children,
}: {
  title: string;
  subtitle: string;
  statusBadge: ReactNode;
  headerActions: ReactNode;
  tabs: { label: string; active: boolean }[];
  children: ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState(getInitialDark);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("darkMode", String(dark));
  }, [dark]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} activeItem="Integrations" />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={() => setDark((d) => !d)}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
        />

        <main className="flex-1 overflow-auto p-6">
          {/* Breadcrumb */}
          <div className="mb-1 flex items-center gap-2">
            <Link href="/integrations" className="text-slate-500 transition-colors hover:text-blue-600 dark:hover:text-blue-400">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">Integrations / {title.replace(" Integration", "")}</span>
          </div>

          {/* Header */}
          <div className="mb-6 flex items-end justify-between">
            <div>
              <div className="mb-1 flex items-center gap-3">
                <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{title}</h1>
                {statusBadge}
              </div>
              <p className="text-sm text-slate-500">{subtitle}</p>
            </div>
            <div className="flex gap-2">{headerActions}</div>
          </div>

          {/* Tabs */}
          <div className="mb-6 border-b border-slate-200 dark:border-slate-700">
            <nav className="flex gap-6">
              {tabs.map((tab) => (
                <button
                  key={tab.label}
                  className={`pb-2 text-sm font-medium transition-colors ${
                    tab.active
                      ? "border-b-2 border-blue-600 text-blue-600"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}>
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
