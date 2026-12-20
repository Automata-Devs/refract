"use client";

import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BadgeArt } from "@/components/profile/badges";
import { cn } from "@/lib/cn";
import { BADGES, GRANTED_BADGE_IDS, type GrantedBadge } from "@/lib/validation/details";

/**
 * A dropdown to pick several badges: a button with the chosen badges as chips, opening a
 * searchable list of checkable options (an ARIA multi-select listbox).
 */
export function BadgePicker({
  value,
  onChange,
  label,
}: {
  value: GrantedBadge[];
  onChange: (next: GrantedBadge[]) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // The list floats above the page (cards below would cover it), lined up with the field.
  const [place, setPlace] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    /** Height left for the list, so it never runs off the screen. */
    room: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const r = field.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      // Opens upwards when there's more room above than below and too little below.
      const up = below < 280 && above > below;
      setPlace({
        ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
        left: r.left,
        width: r.width,
        room: Math.max(140, (up ? above : below) - 100),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);
  const listId = useId();
  const labelId = useId();

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GRANTED_BADGE_IDS.filter(
      (b) => !q || BADGES[b].label.toLowerCase().includes(q) || b.includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = (b: GrantedBadge) =>
    onChange(value.includes(b) ? value.filter((x) => x !== b) : [...value, b]);

  return (
    <div ref={root} className="relative grid gap-1.5">
      <span id={labelId} className="sr-only">
        {label}
      </span>
      <div className="relative">
        <div
          ref={field}
          className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-(--radius-control) border border-white/10 bg-white/[0.03] p-1.5 pr-10"
          onClick={() => setOpen(true)}
        >
          {value.length === 0 ? (
            <span className="px-1.5 text-sm text-ink-400">No badges</span>
          ) : (
            value.map((b) => (
              <span
                key={b}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] py-0.5 pr-1 pl-1.5 text-xs text-ink-100"
              >
                <BadgeArt badge={b} className="size-4" />
                {BADGES[b].label}
                <button
                  type="button"
                  aria-label={`Remove ${BADGES[b].label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(b);
                  }}
                  className="grid size-5 place-items-center rounded-full text-ink-300 hover:bg-white/10 hover:text-ink-100"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            ))
          )}
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((o) => !o);
            }}
            className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-lg text-ink-300 hover:bg-white/5"
          >
            <ChevronsUpDown className="size-4" aria-hidden />
            <span className="sr-only">Choose badges</span>
          </button>
        </div>
      </div>
      {open && place
        ? createPortal(
            <div
              ref={pop}
              style={{ top: place.top, bottom: place.bottom, left: place.left, width: place.width }}
              className="fixed z-[60] rounded-(--radius-control) border border-white/10 bg-ink-850 p-1.5 shadow-2xl"
            >
              <div className="relative mb-1.5">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-400"
                  aria-hidden
                />
                <input
                  ref={search}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActive((i) => Math.min(i + 1, options.length - 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActive((i) => Math.max(i - 1, 0));
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (options[active]) toggle(options[active]);
                    } else if (e.key === "Escape") {
                      setOpen(false);
                    }
                  }}
                  role="combobox"
                  aria-expanded
                  aria-controls={listId}
                  aria-activedescendant={
                    options[active] ? `${listId}-${options[active]}` : undefined
                  }
                  aria-label="Search badges"
                  placeholder="Search badges"
                  className="h-9 w-full rounded-lg border border-white/10 bg-white/[0.03] pr-2 pl-8 text-sm text-ink-100 placeholder:text-ink-400 focus:border-white/25 focus:outline-none"
                />
              </div>
              <ul
                id={listId}
                role="listbox"
                aria-multiselectable
                aria-labelledby={labelId}
                style={{ maxHeight: Math.min(288, place.room) }}
                className="grid gap-0.5 overflow-y-auto"
              >
                {options.length === 0 ? (
                  <li className="px-2.5 py-2 text-sm text-ink-400">No badge matches</li>
                ) : (
                  options.map((b, i) => {
                    const on = value.includes(b);
                    return (
                      <li
                        key={b}
                        id={`${listId}-${b}`}
                        role="option"
                        aria-selected={on}
                        title={BADGES[b].unlock}
                        onMouseEnter={() => setActive(i)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => toggle(b)}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-100",
                          i === active && "bg-white/[0.06]",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-4 shrink-0 place-items-center rounded border",
                            on ? "border-(--accent) bg-(--accent) text-ink-950" : "border-white/25",
                          )}
                        >
                          {on ? <Check className="size-3" /> : null}
                        </span>
                        <BadgeArt badge={b} className="size-5" />
                        <span className="min-w-0 flex-1">
                          <span className="block">{BADGES[b].label}</span>
                          <span className="block truncate text-xs text-ink-400">
                            {BADGES[b].unlock}
                          </span>
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
              <div className="mt-1.5 flex items-center justify-between border-t border-white/10 px-1 pt-1.5 text-xs text-ink-400">
                <span>{value.length} selected</span>
                {value.length ? (
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="rounded px-1.5 py-0.5 hover:bg-white/5 hover:text-ink-100"
                  >
                    Clear all
                  </button>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
