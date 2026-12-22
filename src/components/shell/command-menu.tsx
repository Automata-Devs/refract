"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { holdBack } from "@/components/ui/unsaved-bar";
import { cn } from "@/lib/cn";
import { search, type SearchEntry } from "./search";

const textOf = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Waits for `href` to be the open screen, then scrolls to the heading or field label reading
 * `text`, moves focus there and briefly rings it so the eye lands on it.
 */
function reveal(href: string, text: string) {
  const want = text.trim().toLowerCase();
  const started = performance.now();
  const tick = () => {
    const main = document.getElementById("main");
    const candidates =
      window.location.pathname === href && main
        ? [...main.querySelectorAll<HTMLElement>("h2, h3, label, legend")]
        : [];
    const el =
      candidates.find((n) => textOf(n) === want) ??
      candidates.find((n) => textOf(n).startsWith(want));
    const waiting = performance.now() - started < 8000;
    if (!el) {
      if (waiting) requestAnimationFrame(tick);
      return;
    }
    // On a tabbed screen, open the tab holding it first, then look again once it shows.
    const panel = el.closest<HTMLElement>('[role="tabpanel"][hidden]');
    if (panel) {
      document
        .querySelector<HTMLElement>(`[role="tab"][aria-controls="${CSS.escape(panel.id)}"]`)
        ?.click();
      if (waiting) requestAnimationFrame(tick);
      return;
    }
    const closed = el.closest("details:not([open])");
    if (closed instanceof HTMLDetailsElement) closed.open = true;
    const control = el instanceof HTMLLabelElement ? el.control : null;
    const target =
      el.tagName === "H2"
        ? (el.closest("section") ?? el)
        : control && el.contains(control)
          ? el
          : (el.parentElement ?? el);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    // Focus what changes the setting (the chosen option of a group), else the heading.
    const field =
      control ??
      (el.tagName === "H2"
        ? null
        : target.querySelector<HTMLElement>(
            '[aria-checked="true"], input:checked, input:not([type="hidden"]), select, textarea, button',
          ));
    if (field instanceof HTMLElement) {
      field.focus({ preventScroll: true });
    } else {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      el.setAttribute("data-search-focus", "");
      el.focus({ preventScroll: true });
    }
    target.removeAttribute("data-search-hit");
    void target.offsetWidth; // restart the ring if the same spot is picked twice
    target.setAttribute("data-search-hit", "");
    window.setTimeout(() => target.removeAttribute("data-search-hit"), 2000);
  };
  requestAnimationFrame(tick);
}

/** "⌘K" on Apple devices, "Ctrl K" elsewhere; settled after hydration to match the server. */
const noSubscribe = () => () => {};
export function useShortcutLabel() {
  return useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  );
}

/**
 * Search across screens and settings, opened with Ctrl/⌘+K or the search buttons in the shell.
 * A modal combobox: type to filter, arrow keys to move, Enter to go, Esc to close.
 */
export function CommandMenu({
  entries,
  icons,
  open,
  onClose,
  label,
}: {
  entries: SearchEntry[];
  /** Icon per screen, keyed by href. */
  icons: Record<string, ReactNode>;
  open: boolean;
  onClose: () => void;
  label: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const path = usePathname();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const results = query.trim() ? search(entries, query) : entries.filter((e) => !e.find);
  const current = Math.min(active, Math.max(0, results.length - 1));
  const optionId = (i: number) => `${listId}-${i}`;

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [listId, current, open]);

  const go = (entry: SearchEntry | undefined) => {
    if (!entry) return;
    dialog.current?.close();
    if (entry.href !== path && holdBack(entry.href)) return;
    if (entry.href !== path) router.push(entry.href);
    if (entry.find) reveal(entry.href, entry.find);
    else if (entry.href === path) window.scrollTo({ top: 0 });
  };

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onClose={() => {
        setQuery("");
        setActive(0);
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="fixed inset-x-0 top-[12vh] mx-auto w-[min(36rem,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-(--radius-pane) border border-white/10 bg-ink-900/95 p-0 text-ink-100 shadow-[0_32px_80px_-24px_rgb(0_0_0/0.9)] backdrop-blur-xl backdrop:bg-black/55 backdrop:backdrop-blur-sm"
    >
      {open ? (
        <div className="grid">
          <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
            <Search className="size-4 shrink-0 text-ink-400" aria-hidden />
            <input
              autoFocus
              type="text"
              role="combobox"
              aria-label={label}
              aria-expanded
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={results.length ? optionId(current) : undefined}
              placeholder="Search settings and screens…"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                const n = results.length;
                if (e.key === "ArrowDown" && n) {
                  e.preventDefault();
                  setActive((current + 1) % n);
                } else if (e.key === "ArrowUp" && n) {
                  e.preventDefault();
                  setActive((current - 1 + n) % n);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(results[current]);
                }
              }}
              className="h-14 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink-100 outline-none placeholder:text-ink-400"
            />
            <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 font-sans text-[0.6875rem] text-ink-400 sm:block">
              Esc
            </kbd>
          </div>

          <ul
            id={listId}
            role="listbox"
            aria-label="Results"
            className="max-h-[min(24rem,60vh)] overflow-y-auto p-2 empty:hidden"
          >
            {results.map((entry, i) => (
              <li
                key={`${entry.href}|${entry.title}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === current}
                onMouseMove={() => i !== current && setActive(i)}
                onClick={() => go(entry)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink-200",
                  i === current && "bg-white/[0.07] text-ink-100",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] text-ink-400 [&_svg]:size-3.5",
                    i === current && "text-(--accent)",
                  )}
                >
                  {icons[entry.href] ?? <Search />}
                </span>
                <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                {entry.find ? (
                  <span className="shrink-0 text-xs text-ink-400">
                    <span className="sr-only">in </span>
                    {entry.screen}
                  </span>
                ) : null}
                <CornerDownLeft
                  aria-hidden
                  className={cn("size-3.5 shrink-0 text-ink-400", i !== current && "invisible")}
                />
              </li>
            ))}
          </ul>
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-400">
              Nothing matches “{query.trim()}”. Try another word, like “colour” or “password”.
            </p>
          ) : null}
          <p role="status" className="sr-only">
            {query.trim() ? `${results.length} ${results.length === 1 ? "result" : "results"}` : ""}
          </p>
        </div>
      ) : null}
    </dialog>
  );
}
