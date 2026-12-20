"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { Button } from "./button";

/**
 * The glass bar that slides up when a settings page has unsaved changes, with Discard and Save.
 * While there are changes, leaving the page is held back: closing the tab asks first, and
 * clicking a link to another page shakes the bar instead (discard or save to go).
 */
export function UnsavedBar({
  dirty,
  saving,
  onReset,
  onSave,
  spacer = true,
}: {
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
    const beforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link || bar.current?.contains(link)) return;
      const href = link.getAttribute("href") ?? "";
      // Jumping within the page is fine; going elsewhere isn't.
      if (href.startsWith("#") || link.getAttribute("target") === "_blank") return;
      e.preventDefault();
      e.stopPropagation();
      setShake((n) => n + 1);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  if (!dirty) return null;
  return (
    <>
      {/* Room at the end of the page, so the bar never covers the last field. */}
      {spacer ? <div aria-hidden className="h-20" /> : null}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div
            ref={bar}
            key={shake}
            role="region"
            aria-label="Unsaved changes"
            data-specular=""
            className={cn(
              // Darker than a normal pane: it floats over whatever is behind it.
              "glass glass-prism pointer-events-auto flex w-full max-w-xl flex-wrap items-center gap-x-4 gap-y-3 rounded-(--radius-pane) py-3 pr-3 pl-4 [--glass-blur:28px] [--p-surface:rgb(12_14_17/0.82)] sm:flex-nowrap",
              shake
                ? "unsaved-shake [--p-border:color-mix(in_oklab,var(--color-danger)_45%,transparent)]"
                : "unsaved-in",
            )}
          >
            <span aria-hidden className="relative grid size-2.5 shrink-0 place-items-center">
              <span
                className={cn(
                  "absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden",
                  shake ? "bg-danger" : "bg-(--accent)",
                )}
              />
              <span
                className={cn("size-2.5 rounded-full", shake ? "bg-danger" : "bg-(--accent)")}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink-100">
                {shake ? "Save or discard first" : "Unsaved changes"}
              </p>
              <p className="text-xs text-ink-400">
                {shake
                  ? "Leaving now would lose what you changed."
                  : "Nothing goes live until you save."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 max-sm:w-full max-sm:justify-end">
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
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
