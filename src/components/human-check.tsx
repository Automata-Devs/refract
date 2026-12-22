"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { HumanAction } from "@/lib/human-check";

type Turnstile = {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: "dark";
      size: "flexible";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => boolean;
    },
  ) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<Turnstile> | null = null;

/** Loads Cloudflare's script once, and only on pages that show the check. */
function load(): Promise<Turnstile> {
  return (loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => {
      const api = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (api) resolve(api);
      else reject(new Error("turnstile missing"));
    };
    s.onerror = () => reject(new Error("turnstile blocked"));
    document.head.append(s);
  }).catch((e) => {
    loading = null; // so opening the form again retries
    throw e;
  }));
}

export type HumanCheckHandle = { reset: () => void };

/**
 * Cloudflare Turnstile: most people see it tick itself, some tap a checkbox. `onToken` gets the
 * proof to send along with the form, or "" when there is none (yet). A proof works once, so call
 * `reset` after a failed submit.
 */
export function HumanCheck({
  siteKey,
  action,
  onToken,
  ref,
}: {
  siteKey: string | null;
  action: HumanAction;
  onToken: (token: string) => void;
  ref?: Ref<HumanCheckHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: Turnstile; id: string } | null>(null);
  const [failed, setFailed] = useState(siteKey === null);

  useImperativeHandle(ref, () => ({
    reset: () => {
      onToken("");
      if (widget.current) widget.current.api.reset(widget.current.id);
    },
  }));

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    load().then(
      (api) => {
        if (gone || !box.current) return;
        const id = api.render(box.current, {
          sitekey: siteKey,
          action,
          theme: "dark",
          size: "flexible",
          callback: (token) => {
            setFailed(false);
            onToken(token);
          },
          "expired-callback": () => onToken(""),
          "error-callback": () => {
            setFailed(true);
            onToken("");
            return true;
          },
        });
        if (id) widget.current = { api, id };
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
    };
  }, [siteKey, action, onToken]);

  return (
    <div className="grid gap-2">
      <div ref={box} className="min-h-[65px]" />
      {failed ? (
        <p role="alert" className="text-sm text-danger">
          The security check didn&apos;t load. Turn off any ad blocker for this page, then reload
          it.
        </p>
      ) : null}
    </div>
  );
}
