"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { DocArticle } from "./doc-article";
import { DocSidebar } from "./doc-sidebar";
import { docDetails } from "./doc-detail-data";

export function DocumentationDetail({ slug }: { slug: string }) {
  const doc = docDetails[slug];
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("draftly-theme") === "dark";
  });
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("draftly-theme", dark ? "dark" : "light");
    }
  }, [dark]);

  function toggleTheme() {
    setDark((current) => !current);
  }

  if (!doc) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-500">
        Document not found
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-white dark:bg-slate-900">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        activeItem="Documentation"
      />
      <main className="flex flex-1 flex-col">
        <Topbar
          query={query}
          setQuery={setQuery}
          onMenu={() => setMobileNavOpen(true)}
          onTheme={toggleTheme}
          dark={dark}
          onRun={() => {}}
          workflowRunning={false}
          title="Documentation"
          subtitle={doc.title}
        />
        <div className="flex flex-1 overflow-hidden">
          <DocArticle doc={doc} />
          <DocSidebar doc={doc} />
        </div>
      </main>
    </div>
  );
}
