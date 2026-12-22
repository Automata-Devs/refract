"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";

/**
 * Notification toasts. Call `toast.success("Saved")` (or `toast.error`, `toast.info`,
 * `toast.result(res)`) from any client component; the <Toaster /> in the root layout shows them.
 */

type Tone = "success" | "error" | "info";
/** Taking something back. `commit` runs once the chance is gone: the toast left without Undo. */
type Undo = { undo: () => void; commit: () => void };
type Item = { id: number; tone: Tone; message: string; undo?: Undo };

let items: Item[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function dismiss(id: number) {
  const gone = items.find((t) => t.id === id);
  items = items.filter((t) => t !== gone);
  emit();
  gone?.undo?.commit();
}

function takeBack(item: Item) {
  items = items.filter((t) => t !== item);
  emit();
  item.undo?.undo();
}

function show(tone: Tone, message: string, undo?: Undo) {
  const id = nextId++;
  // At most four at once: the oldest makes room.
  const next = [...items, { id, tone, message, undo }];
  items = next.slice(-4);
  emit();
  next.slice(0, -4).forEach((t) => t.undo?.commit());
  return id;
}

export const toast = Object.assign((message: string) => show("info", message), {
  success: (message: string) => show("success", message),
  error: (message: string) => show("error", message),
  info: (message: string) => show("info", message),
  /** Something that can still be taken back: stays a little longer, with an Undo button. */
  undoable: (message: string, undo: Undo) => show("info", message, undo),
  /** A server action's result: its message when it worked, its error when it didn't. */
  result: (res: ActionResult, fallback = "Done.") =>
    res.ok ? show("success", res.message ?? fallback) : show("error", res.error),
  dismiss,
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

const ICON = { success: CircleCheck, error: CircleAlert, info: Info };
const LIFETIME: Record<Tone, number> = { success: 4000, info: 5000, error: 8000 };
const UNDO_MS = 7000;

function ToastCard({ item }: { item: Item }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismiss(item.id), item.undo ? UNDO_MS : LIFETIME[item.tone]);
    return () => clearTimeout(timer);
  }, [item, paused]);
  const Icon = ICON[item.tone];
  return (
    <li
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="toast-in pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-white/10 bg-ink-800 px-4 py-3 text-sm text-ink-100 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.8)]"
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          item.tone === "success" && "text-success",
          item.tone === "error" && "text-danger",
          item.tone === "info" && "text-(--accent)",
        )}
      />
      <p
        role={item.tone === "error" ? "alert" : "status"}
        className="min-w-0 flex-1 leading-relaxed break-words"
      >
        {item.message}
      </p>
      {item.undo ? (
        <button
          type="button"
          onClick={() => takeBack(item)}
          className="-my-1 rounded-lg px-2 py-1 font-medium text-(--accent) hover:bg-white/[0.06]"
        >
          Undo
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => dismiss(item.id)}
        aria-label="Dismiss"
        className="-mr-1 rounded p-0.5 text-ink-400 transition-colors hover:text-ink-100 focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

export function Toaster() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => items,
  );
  const ref = useRef<HTMLOListElement>(null);
  // As a popover the stack sits in the top layer, so it shows above an open dialog too. Showing
  // it again on each change puts it above any dialog opened since.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list]);
  return (
    <ol
      ref={ref}
      popover="manual"
      data-toaster=""
      aria-label="Notifications"
      className="pointer-events-none fixed inset-auto top-4 right-4 z-[100] m-0 grid w-[calc(100vw-2rem)] justify-items-end gap-2 overflow-visible border-0 bg-transparent p-0 text-inherit sm:w-96"
    >
      {list.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </ol>
  );
}
