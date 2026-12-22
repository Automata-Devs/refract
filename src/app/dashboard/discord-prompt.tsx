"use client";

import { useEffect, useId, useRef } from "react";
import { siDiscord } from "simple-icons";
import { useConsent } from "@/components/cookie-consent";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button, buttonClass } from "@/components/ui/button";
import { socials } from "@/config/socials";
import { DISCORD_PROMPT_KEY, promptDue } from "@/lib/discord-banner";

const read = () => {
  try {
    return localStorage.getItem(DISCORD_PROMPT_KEY);
  } catch {
    return "never"; // No storage, so the answer couldn't be remembered: don't nag.
  }
};
const remember = (value: string) => {
  try {
    localStorage.setItem(DISCORD_PROMPT_KEY, value);
  } catch {
    // Nothing to do.
  }
};

/**
 * Asks people to join the Discord server when they reach the dashboard after signing up or logging
 * in. Joining (or already being in) ends it for this browser; closing it any other way is "not now".
 */
export function DiscordPrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef("");
  const id = useId();
  // One question at a time: the cookie choice comes first.
  const ready = !!useConsent();

  useEffect(() => {
    const d = dialog.current;
    if (ready && d && !d.open && promptDue(read(), Date.now())) d.showModal();
  }, [ready]);

  if (!socials.discord) return null;
  const done = () => {
    answer.current = "never";
    // Saved now as well: the close event comes a moment later, and they may leave before it does.
    remember("never");
    dialog.current?.close();
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      onClose={() => remember(answer.current || String(Date.now()))}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto w-[min(24rem,calc(100vw-1.5rem))] max-w-none rounded-(--radius-pane) border border-white/10 bg-ink-900 p-0 font-sans text-ink-100 shadow-[0_32px_80px_-24px_rgb(0_0_0/0.9)] backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="grid justify-items-center gap-4 p-6 text-center">
        <span
          aria-hidden
          className="grid size-14 place-items-center rounded-2xl bg-[#5865f2] text-white"
        >
          <BrandIcon icon={siDiscord} className="size-7" />
        </span>
        <div className="grid gap-1.5">
          <h2 id={`${id}-t`} className="font-display text-3xl tracking-tight">
            Join our Discord
          </h2>
          <p id={`${id}-d`} className="text-sm leading-relaxed text-ink-300">
            Get help, hear about new features first and tell us what to build next.
          </p>
        </div>
        <div className="grid w-full gap-2">
          <a
            href={socials.discord}
            target="_blank"
            rel="noopener noreferrer"
            onClick={done}
            className={buttonClass({}, "w-full")}
          >
            Join the server<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" size="sm" onClick={done}>
              I&apos;m already in
            </Button>
            <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>
              Not now
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
