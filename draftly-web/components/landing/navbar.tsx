"use client";

import Link from "next/link";
import { ChevronDown, Menu } from "lucide-react";
import { useState } from "react";

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="relative z-50 bg-transparent">
      <div className="container-draftly flex h-[70px] items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 text-[1.45rem] font-extrabold tracking-[-0.04em]">
          <span className="flex size-9 items-center justify-center rounded-[7px] bg-primary text-xl font-black text-primary-foreground">
            D
          </span>

          <span>Draftly</span>
        </Link>

        <nav className="hidden items-center gap-12 md:flex">
          <Link
            href="#product"
            className="flex items-center gap-1 text-xs font-bold text-foreground transition hover:text-primary">
            Product
            <ChevronDown className="size-3 text-primary" />
          </Link>

          <Link
            href="#how-it-works"
            className="text-xs font-bold text-foreground transition hover:text-primary">
            How it works
          </Link>

          <Link
            href="#integrations"
            className="text-xs font-bold text-foreground transition hover:text-primary">
            Integrations
          </Link>

          <Link
            href="#resources"
            className="flex items-center gap-1 text-xs font-bold text-foreground transition hover:text-primary">
            Resources
            <ChevronDown className="size-3 text-primary" />
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/login"
            className="rounded-lg px-4 py-2 text-xs font-bold text-foreground transition hover:bg-surface-secondary">
            Sign in
          </Link>

          <Link
            href="/signup"
            className="rounded-[7px] bg-primary px-5 py-3 text-xs font-bold text-primary-foreground shadow-[0_10px_28px_rgba(67,56,242,0.25)] transition hover:opacity-90">
            Start building
          </Link>
        </div>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg border border-border bg-white p-2 md:hidden"
          aria-label="Open menu">
          <Menu className="size-5" />
        </button>
      </div>

      {open && (
        <div className="border-t border-border bg-background md:hidden">
          <nav className="container-draftly flex flex-col gap-5 py-6">
            <Link href="#product">Product</Link>
            <Link href="#how-it-works">How it works</Link>
            <Link href="#integrations">Integrations</Link>
            <Link href="#resources">Resources</Link>

            <Link
              href="/signup"
              className="rounded-lg bg-foreground px-4 py-3 text-center text-sm font-medium text-background">
              Start building
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
