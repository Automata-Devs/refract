"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { Button } from "./button";

/** The bars on screen that have changes. Each says whether it holds back going to a path. */
const bars = new Set<(path: string | null) => boolean>();

/**
 * For ways of leaving that aren't a link: ask before going to `path`, or null when everything
 * would go, like logging out. True means stay; the bar has said why.
 */
export const holdBack = (path: string | null) => [...bars].some((held) => held(path));

/** The part of the Navigation API that catches the browser's Back button, where it exists. */
type Traverse = Event & { navigationType: string; destination: { url: string } };

/**
 * The glass bar that slides up when a settings page has unsaved changes, with Discard and Save.
 * While there are changes, leaving the page is held back: closing the tab asks first, and
 * going to another page shakes the bar instead (discard or save to go).
 */
export function UnsavedBar({
  dirty,
  saving,
  onReset,
  onSave,
  spacer = true,
  keeps,
  aboveNav = false,
}: {
  /** Paths that keep the changes, so going there is fine. */
  keeps?: RegExp;
  /** Sits above the editor's bottom bar on small screens. */
  aboveNav?: boolean;
  /** Leave room at the end of the page. Off for bars opened from inside a list item. */
  spacer?: boolean;
  dirty: boolean;
  saving: boolean;
  onReset: () => void;
  onSave: () => void;
}) {
  const [shake, setShake] = useState(0);
  const bar = useRef<HTMLDivElement>(null);

  // The warning fades back to the calm state after a few seconds, and is gone once saved.
  useEffect(() => {
    if (!shake) return;
    const timer = setTimeout(() => setShake(0), 5000);
    return () => clearTimeout(timer);
  }, [shake]);
  if (!dirty && shake) setShake(0);

  useEffect(() => {
    if (!dirty) return;
    const held = (path: string | null) => {
      if (path !== null && keeps?.test(path)) return false;
      // A menu over the page would hide the bar.
      document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
      setShake((n) => n + 1);
      return true;
    };
    bars.add(held);
    const beforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onTraverse = (e: Event) => {
      const { navigationType, destination } = e as Traverse;
      if (navigationType !== "traverse" || !e.cancelable) return;
      const to = new URL(destination.url);
      if (to.origin === location.origin && held(to.pathname)) e.preventDefault();
    };
    const { navigation } = window as { navigation?: EventTarget };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link || bar.current?.contains(link)) return;
      // Links in the preview don't go anywhere, and these open a new tab.
      if (link.closest("[data-pickable]") || e.ctrlKey || e.metaKey) return;
      const href = link.getAttribute("href") ?? "";
      // Jumping within the page is fine; going elsewhere isn't.
      if (href.startsWith("#") || link.getAttribute("target") === "_blank") return;
      if (!held(new URL(href, location.href).pathname)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onTraverse);
    return () => {
      bars.delete(held);
      navigation?.removeEventListener("navigate", onTraverse);
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, keeps]);

  if (!dirty) return null;
  return (
    <>
      {/* Room at the end of the page, so the bar never covers the last field. */}
      {spacer ? <div aria-hidden className="h-20" /> : null}
      {createPortal(
        <div
          className={cn(
            "pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4",
            aboveNav && "max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-sm:px-2",
          )}
        >
          <div
            ref={bar}
            key={shake}
            role="region"
            aria-label="Unsaved changes"
            data-specular=""
            className={cn(
              // Darker than a normal pane: it floats over whatever is behind it.
              "glass glass-prism pointer-events-auto flex w-full max-w-xl items-center gap-x-4 gap-y-3 rounded-(--radius-pane) py-3 pr-3 pl-4 [--glass-blur:28px] [--p-surface:rgb(12_14_17/0.82)] sm:pl-5",
              shake
                ? "unsaved-shake [--p-border:color-mix(in_oklab,var(--color-danger)_45%,transparent)]"
                : "unsaved-in",
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink-100">
                {shake ? "Save or discard first" : "Unsaved changes"}
              </p>
              <p className={cn("text-xs text-ink-400", !shake && "max-sm:hidden")}>
                {shake
                  ? "Leaving now would lose what you changed."
                  : "Nothing goes live until you save."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setShake(0);
                  onReset();
                }}
              >
                Discard
              </Button>
              <Button size="sm" disabled={saving} onClick={onSave}>
                {saving ? (
                  "Saving…"
                ) : (
                  <span>
                    Save<span className="max-sm:sr-only"> changes</span>
                  </span>
                )}
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
