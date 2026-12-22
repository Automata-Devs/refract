"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { inOrder } from "@/lib/in-order";
import { withoutPlus, withoutPlusExtras } from "@/lib/plus";
import type { ProfileExtras } from "@/lib/validation/details";
import type { Theme } from "@/lib/validation/theme";
import { toast } from "@/components/ui/toast";
import { reorderLinks, saveExtras, saveProfileDetails, saveTheme } from "./actions";
import type { Details } from "./profile-details-form";

export type Draft = {
  details: Details;
  extras: ProfileExtras;
  theme: Theme;
  /** Ids of the links and other blocks, top to bottom. Social icons aren't in it. */
  order: string[];
};
type Part = keyof Draft;
const PARTS: Part[] = ["details", "extras", "theme", "order"];

/** What the page's owner sees about their changes. */
export type SaveStatus = "saved" | "typing" | "saving" | "failed";

const HISTORY = 60;
/** Changes to the same setting this close together are one step back, like a dragged slider. */
const SAME_STEP_MS = 900;
const SAVE_AFTER_MS = 700;

/** A field whose words are still being written. */
const isText = (el: Element | null) =>
  !!el?.matches("textarea, input:not([type=range], [type=checkbox], [type=color], [type=file])");

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The names of what differs, two levels deep: "theme.style.radius". */
function changed(a: object, b: object, path = "", depth = 0): string {
  return Object.keys({ ...a, ...b })
    .map((k) => {
      const x = (a as Record<string, unknown>)[k];
      const y = (b as Record<string, unknown>)[k];
      if (same(x, y)) return "";
      const here = `${path}.${k}`;
      return depth < 2 && x && y && typeof x === "object" && typeof y === "object"
        ? changed(x, y, here, depth + 1)
        : here;
    })
    .filter(Boolean)
    .join();
}

/**
 * The page being edited: one draft for all three editor screens, with undo and redo. Nothing is
 * saved until `save` is called.
 *
 * Guided setup has no save button, so there (`auto`) it saves itself: looks and switches a moment
 * after the last change, text once the field is left, because half-typed words would be checked by
 * moderation as if they were meant.
 */
export function useDraft(
  initial: Omit<Draft, "order">,
  pageId: string,
  plus: boolean,
  /** The page's blocks as the server has them now, links added since the editor opened included. */
  stored: { id: string; type: string }[],
  { auto = false } = {},
) {
  const listed = stored.filter((b) => b.type !== "social");
  const [history, setHistory] = useState({
    past: [] as Draft[],
    now: { ...initial, order: listed.map((b) => b.id) } as Draft,
    future: [] as Draft[],
  });
  const [saved, setSaved] = useState(history.now);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const step = useRef({ key: "", at: 0 });
  const { now } = history;

  /** Free accounts can try Refract Prism looks in the preview; those parts aren't saved. */
  const savable = useCallback(
    (d: Draft): Draft =>
      plus ? d : { ...d, theme: withoutPlus(d.theme), extras: withoutPlusExtras(d.extras) },
    [plus],
  );
  const pending = PARTS.filter((p) => !same(savable(now)[p], savable(saved)[p]));
  const dirty = pending.length > 0;

  const edit = useCallback(
    (patch: Partial<Draft>, how: { step?: boolean } = {}) => {
      const next = { ...now, ...patch };
      const key = changed(now, next);
      if (!key) return;
      const at = Date.now();
      const join = !how.step && key === step.current.key && at - step.current.at < SAME_STEP_MS;
      step.current = { key, at };
      setTyping(!how.step && isText(document.activeElement));
      setHistory((h) => ({
        past: join ? h.past : [...h.past, h.now].slice(-HISTORY),
        now: { ...h.now, ...patch },
        future: [],
      }));
    },
    [now],
  );

  const move = useCallback((back: boolean) => {
    step.current = { key: "", at: 0 };
    setTyping(false);
    setHistory((h) => {
      const from = back ? h.past : h.future;
      const next = back ? from.at(-1) : from[0];
      if (!next) return h;
      return back
        ? { past: from.slice(0, -1), now: next, future: [h.now, ...h.future] }
        : { past: [...h.past, h.now], now: next, future: from.slice(1) };
    });
  }, []);

  /** Back to what's saved. It's a step like any other, so Undo returns the changes. */
  const discard = () => {
    step.current = { key: "", at: 0 };
    setTyping(false);
    setErrors({});
    setHistory((h) => ({ past: [...h.past, h.now].slice(-HISTORY), now: saved, future: [] }));
  };

  /** True once everything is saved. */
  const save = useCallback(async () => {
    if (!pending.length) return true;
    const draft = savable(now);
    const send: Record<Part, () => Promise<ActionResult>> = {
      details: () => saveProfileDetails(pageId, draft.details),
      extras: () => saveExtras(pageId, draft.extras),
      theme: () => saveTheme(pageId, draft.theme),
      order: () =>
        reorderLinks(
          pageId,
          inOrder(listed, draft.order).map((b) => b.id),
        ),
    };
    setSaving(true);
    const results = await Promise.all(
      pending.map((part) =>
        send[part]().catch((): ActionResult => ({
          ok: false,
          error: "Couldn't save. Check your connection and try again.",
        })),
      ),
    );
    const fields: Record<string, string> = {};
    const done: Partial<Draft> = {};
    let problem: string | null = null;
    results.forEach((res, i) => {
      if (res.ok) Object.assign(done, { [pending[i]]: draft[pending[i]] });
      else {
        Object.assign(fields, res.fields);
        problem = res.fields
          ? `Check the highlighted fields${auto ? "" : " on Profile"}.`
          : res.error;
      }
    });
    setSaved((s) => ({ ...s, ...done }));
    setErrors(fields);
    setFailed(problem ? now : null);
    setSaving(false);
    if (problem) toast.error(problem);
    return !problem;
  }, [auto, now, pageId, pending, savable, listed]);

  // The newest save, for the timers and page events below.
  const latest = useRef({ save, dirty });
  useEffect(() => {
    latest.current = { save, dirty };
  });

  useEffect(() => {
    if (!auto || !dirty || typing || saving || failed === now) return;
    const timer = setTimeout(() => void latest.current.save(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [auto, now, dirty, typing, saving, failed]);

  // Leaving takes what's left with it: another screen, another tab, or closing this one.
  useEffect(() => {
    if (!auto) return;
    const flush = () => {
      if (document.visibilityState === "hidden" && latest.current.dirty) void latest.current.save();
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current.dirty) e.preventDefault();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", warn);
      if (latest.current.dirty) void latest.current.save();
    };
  }, [auto]);

  // Undo from the keyboard, except while typing: there it belongs to the field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (isText(e.target as Element)) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      move(key === "z" && !e.shiftKey);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  const status: SaveStatus =
    saving || (dirty && !typing && failed !== now)
      ? "saving"
      : failed === now && dirty
        ? "failed"
        : dirty
          ? "typing"
          : "saved";

  return {
    draft: now,
    edit,
    undo: history.past.length ? () => move(true) : null,
    redo: history.future.length ? () => move(false) : null,
    status,
    dirty,
    saving,
    errors,
    /** For the editor's `onBlur`: leaving a text field finishes it. */
    onBlur: () => setTyping(false),
    save,
    discard,
  };
}
