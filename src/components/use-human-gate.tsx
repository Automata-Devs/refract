"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HumanAction } from "@/lib/human-check";
import { HumanCheck, type HumanCheckHandle } from "./human-check";

/**
 * Cloudflare's check for forms that usually don't need it. Nothing loads until the form calls
 * `ask`; then the check appears, and `run` is called with its proof as soon as it's solved, which
 * for most people takes no tap at all. A proof works once, so call `spent` after a try that used
 * one and didn't get through.
 */
export function useHumanGate(
  siteKey: string | null,
  action: HumanAction,
  run: (token: string) => unknown,
) {
  const [shown, setShown] = useState(false);
  const token = useRef("");
  const waiting = useRef(false);
  const handle = useRef<HumanCheckHandle>(null);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });

  const onToken = useCallback((value: string) => {
    token.current = value;
    if (!value || !waiting.current) return;
    waiting.current = false;
    latest.current(value);
  }, []);

  return {
    /** Submit: goes straight ahead, or waits for the check if it's on screen and unsolved. */
    submit() {
      if (shown && !token.current) waiting.current = true;
      else run(token.current);
    },
    /** The check is needed: shows it (or a fresh one) and runs again once it's solved. */
    ask() {
      token.current = "";
      waiting.current = true;
      if (shown) handle.current?.reset();
      else setShown(true);
    },
    spent() {
      handle.current?.reset();
    },
    hide() {
      token.current = "";
      waiting.current = false;
      setShown(false);
    },
    shown,
    check: shown ? (
      <div className="grid gap-2">
        <p role="status" className="text-sm text-ink-300">
          One quick security check, then we&apos;ll carry on.
        </p>
        <HumanCheck ref={handle} siteKey={siteKey} action={action} onToken={onToken} />
      </div>
    ) : null,
  };
}
