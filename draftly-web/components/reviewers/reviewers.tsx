"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { MembersTable } from "./members-table";
import { RoleDefinitions } from "./role-definitions";

function getInitialDark(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("darkMode") === "true";
}

export function Reviewers() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState(getInitialDark);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("darkMode", String(dark));
  }, [dark]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} activeItem="Reviews" />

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
          {/* Header */}
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Members & Access</h1>
              <p className="mt-1 text-sm text-slate-500">Manage workspace participants, roles, and permission levels.</p>
            </div>
          </div>

          {/* Bento grid */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
            <MembersTable />
            <RoleDefinitions />
          </div>
        </main>
      </div>
    </div>
  );
}
