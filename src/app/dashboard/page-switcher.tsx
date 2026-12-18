"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { switchPage } from "./pages/actions";

export type SwitcherPage = { id: string; slug: string; displayName: string; published: boolean };

/** Picks which of the user's pages the dashboard edits. A plain disclosure with forms inside. */
export function PageSwitcher({ pages, current }: { pages: SwitcherPage[]; current: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const active = pages.find((p) => p.id === current) ?? pages[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 max-w-full min-w-0 items-center gap-2 rounded-(--radius-control) border border-white/10 bg-ink-900/60 pr-2.5 pl-3 text-sm hover:border-white/20"
      >
        <span className="sr-only">Editing page:</span>
        <span className="truncate font-mono text-ink-100">@{active.slug}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-ink-400" aria-hidden />
      </button>
      {open ? (
        <div
          id={listId}
          className="absolute top-12 left-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-(--radius-control) border border-white/10 bg-ink-850 p-1.5 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.7)]"
        >
          <ul aria-label="Your pages" className="grid gap-0.5">
            {pages.map((p) => (
              <li key={p.id}>
                <form action={switchPage.bind(null, p.id, path)}>
                  <button
                    type="submit"
                    aria-current={p.id === active.id ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-white/5",
                      p.id === active.id && "bg-white/[0.06]",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink-100">{p.displayName}</span>
                      <span className="block truncate font-mono text-xs text-ink-300">
                        @{p.slug}
                        {p.published ? "" : " · draft"}
                      </span>
                    </span>
                    {p.id === active.id ? (
                      <Check className="size-4 shrink-0 text-(--accent)" aria-hidden />
                    ) : null}
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-white/[0.06] pt-1">
            <Link
              href="/dashboard/pages"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink-300 hover:bg-white/5 hover:text-ink-100"
            >
              <Plus className="size-4" aria-hidden />
              Manage pages
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
