"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

/**
 * The bar that slides up when a settings page has unsaved changes, with Reset and Save Changes.
 * While there are changes, leaving the page is held back: closing the tab asks first, and
 * clicking a link to another page shakes the bar instead (Reset or save to go).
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
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div
            ref={bar}
            key={shake}
            role="region"
            aria-label="Unsaved changes"
            className={cn(
              "pointer-events-auto flex w-full max-w-2xl flex-wrap items-center gap-x-4 gap-y-3 rounded-(--radius-pane) border px-4 py-3 shadow-[0_20px_50px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl sm:flex-nowrap sm:px-5",
              shake
                ? "unsaved-shake border-danger/60 bg-[#3a1d22]/95"
                : "unsaved-in border-white/10 bg-ink-900/95",
            )}
          >
            <span
              aria-hidden
              className="grid size-7 shrink-0 place-items-center rounded-full bg-[#f0b232] text-sm font-bold text-ink-950"
            >
              !
            </span>
            <p className="min-w-0 flex-1 text-[0.9375rem] font-medium text-ink-100">
              {shake ? "Save or reset your changes first!" : "Careful — you have unsaved changes!"}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShake(0);
                  onReset();
                }}
                disabled={saving}
                className="rounded-(--radius-control) px-3 py-2 text-sm font-medium text-[#a5b4fc] hover:underline focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:outline-none disabled:opacity-50"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="rounded-(--radius-control) bg-[#248046] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1a6334] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
