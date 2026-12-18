"use client";

import { Cookie, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  CONSENT_EVENT,
  CONSENT_KEY,
  CONSENT_OPEN_EVENT,
  parseConsent,
  saveConsent,
  type Consent,
} from "@/lib/consent";

const subscribe = (onChange: () => void) => {
  window.addEventListener(CONSENT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};
const read = () => {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
};

/**
 * The visitor's stored choice: `undefined` while rendering on the server (unknown), `null` when
 * they haven't chosen yet or it expired.
 */
export function useConsent(): Consent | null | undefined {
  const raw = useSyncExternalStore(subscribe, read, () => undefined);
  return raw === undefined ? undefined : parseConsent(raw);
}

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 rounded-(--radius-control) border border-white/[0.07] bg-white/[0.02] p-3.5">
      <div className="grid gap-0.5">
        <label htmlFor={id} className="text-sm font-medium text-ink-100">
          {label}
        </label>
        <p id={`${id}-d`} className="text-sm text-ink-400">
          {description}
        </p>
      </div>
      <span className="relative mt-0.5 shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={`${id}-d`}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer absolute inset-0 z-10 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        <span
          aria-hidden
          className="block h-6 w-10 rounded-full bg-white/10 transition-colors peer-checked:bg-(--accent) peer-focus-visible:ring-3 peer-focus-visible:ring-(--accent)/30 peer-disabled:opacity-60 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-ink-100 after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-ink-950"
        />
      </span>
    </div>
  );
}

/**
 * Asks once, on any page, whether embedded players may load straight away. Accept and reject
 * are equally easy, the settings can be reopened from any footer, and nothing optional loads
 * before a choice is made.
 */
export function CookieConsent() {
  const consent = useConsent();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [embeds, setEmbeds] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const show = () => {
      setEmbeds(parseConsent(read())?.embeds ?? false);
      setOpen(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, show);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, show);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  const choose = (value: boolean) => {
    saveConsent(value);
    dialog.current?.close();
  };

  return (
    <>
      {consent === null && !open ? (
        <section
          aria-labelledby={titleId}
          className="fixed inset-x-3 bottom-3 z-[70] grid gap-3 rounded-(--radius-pane) border border-white/10 bg-ink-900/95 p-4 font-sans text-ink-100 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl sm:right-auto sm:bottom-5 sm:left-5 sm:w-[25rem] sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-(--accent)"
            >
              <Cookie className="size-4" />
            </span>
            <div className="grid gap-1">
              <h2 id={titleId} className="text-[0.9375rem] font-medium">
                Cookies
              </h2>
              <p className="text-sm leading-relaxed text-ink-300">
                We only use cookies that keep you logged in. With your OK, players from YouTube,
                Spotify and others also load straight away. Those services may set their own
                cookies.{" "}
                <Link href="/cookies" className="text-ink-100 underline underline-offset-2">
                  Cookie statement
                </Link>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="glass" size="sm" onClick={() => choose(false)}>
              Reject all
            </Button>
            <Button variant="glass" size="sm" onClick={() => choose(true)}>
              Accept all
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="col-span-2"
              onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
            >
              Choose what to allow
            </Button>
          </div>
        </section>
      ) : null}

      <dialog
        ref={dialog}
        aria-labelledby={`${titleId}-settings`}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto w-[min(30rem,calc(100vw-1.5rem))] max-w-none rounded-(--radius-pane) border border-white/10 bg-ink-900 p-0 font-sans text-ink-100 shadow-[0_32px_80px_-24px_rgb(0_0_0/0.9)] backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        {open ? (
          <div className="grid gap-4 p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="grid gap-1">
                <h2 id={`${titleId}-settings`} className="text-lg font-medium">
                  Cookie settings
                </h2>
                <p className="text-sm text-ink-400">
                  Change this any time from &ldquo;Cookie settings&rdquo; at the bottom of a page.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => dialog.current?.close()}
                className="-mt-1 -mr-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <Toggle
              label="Necessary"
              description="Keep you logged in, protect sign-in and remember this choice. Always on."
              checked
              disabled
            />
            <Toggle
              label="Embedded players"
              description="Load YouTube, Spotify, SoundCloud, Twitch, TikTok and Apple Music players without an extra tap. Those services see your IP address and may set their own cookies."
              checked={embeds}
              onChange={setEmbeds}
            />
            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="glass" size="sm" onClick={() => choose(false)}>
                Reject all
              </Button>
              <Button variant="glass" size="sm" onClick={() => choose(true)}>
                Accept all
              </Button>
              <Button size="sm" onClick={() => choose(embeds)}>
                Save choices
              </Button>
            </div>
            <Link
              href="/cookies"
              onClick={() => dialog.current?.close()}
              className="text-sm text-ink-400 underline underline-offset-2 hover:text-ink-100"
            >
              Read the cookie statement
            </Link>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

/** A footer link that reopens the cookie settings. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
      className={className}
    >
      Cookie settings
    </button>
  );
}
