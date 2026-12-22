"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { holdBack } from "@/components/ui/unsaved-bar";
import { cn } from "@/lib/cn";
import { switchPage } from "./pages/actions";

export type SwitcherPage = {
  id: string;
  slug: string;
  displayName: string;
  published: boolean;
  avatarKey: string | null;
};

function PageAvatar({ page, className }: { page: SwitcherPage; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full border border-white/10 bg-ink-800 font-display text-ink-200",
        className,
      )}
    >
      {page.avatarKey ? (
        // eslint-disable-next-line @next/next/no-img-element -- small, already-sized avatar
        <img src={`/media/${page.avatarKey}`} alt="" className="size-full object-cover" />
      ) : (
        (page.displayName.trim()[0] ?? page.slug[0]).toUpperCase()
      )}
    </span>
  );
}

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
        className="flex w-full min-w-0 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-1.5 pr-2 text-left transition-colors hover:border-white/20 hover:bg-white/[0.05]"
      >
        <PageAvatar page={active} className="size-8 text-sm" />
        <span className="min-w-0 flex-1">
          <span className="sr-only">Editing page: </span>
          <span className="block truncate text-[0.8125rem] text-ink-100">{active.displayName}</span>
          <span className="flex items-center gap-1.5 text-xs text-ink-300">
            <span
              aria-hidden
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                active.published ? "bg-success" : "bg-ink-500",
              )}
            />
            <span className="truncate">@{active.slug}</span>
            <span className="sr-only">{active.published ? ", live" : ", draft"}</span>
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-ink-400" aria-hidden />
      </button>
      {open ? (
        <div
          id={listId}
          className="mt-1.5 rounded-(--radius-control) border border-white/10 bg-ink-850 p-1.5"
        >
          <ul aria-label="Your pages" className="grid gap-0.5">
            {pages.map((p) => (
              <li key={p.id}>
                <form
                  action={switchPage.bind(null, p.id, path)}
                  onSubmit={(e) => holdBack(null) && e.preventDefault()}
                >
                  <button
                    type="submit"
                    aria-current={p.id === active.id ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-white/5",
                      p.id === active.id && "bg-white/[0.06]",
                    )}
                  >
                    <PageAvatar page={p} className="size-7 text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink-100">{p.displayName}</span>
                      <span className="block truncate text-xs text-ink-300">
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
