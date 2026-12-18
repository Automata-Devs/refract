"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ENTER_EVENT } from "./music-player";

/**
 * A full-screen layer over the page that visitors tap to come in. The page is already rendered
 * underneath (for search engines and for the blur), but can't be reached until they enter.
 */
export function EnterGate({ text, children }: { text: string; children: ReactNode }) {
  const [state, setState] = useState<"closed" | "opening" | "open">("closed");

  function enter() {
    // Dispatched inside the tap: browsers only let audio start from a user gesture.
    window.dispatchEvent(new Event(ENTER_EVENT));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return setState("open");
    setState("opening");
    setTimeout(() => setState("open"), 450);
  }

  return (
    <>
      <div inert={state === "closed"} className="contents">
        {children}
      </div>
      {state === "open" ? null : (
        <button
          type="button"
          autoFocus
          onClick={enter}
          className={cn(
            "fixed inset-0 z-50 grid cursor-pointer place-items-center bg-black/35 px-6 text-white backdrop-blur-2xl transition-[opacity,backdrop-filter] duration-500 ease-out focus-visible:outline-none",
            state === "opening" && "pointer-events-none opacity-0 backdrop-blur-none",
          )}
        >
          <span className="grid justify-items-center gap-3 font-(family-name:--p-font)">
            <span className="text-lg tracking-wide text-balance sm:text-xl">
              {text || "Tap to enter"}
            </span>
            <span
              aria-hidden
              className="h-px w-16 bg-(--accent) shadow-[0_0_12px_var(--accent)] motion-safe:animate-pulse"
            />
          </span>
        </button>
      )}
    </>
  );
}
