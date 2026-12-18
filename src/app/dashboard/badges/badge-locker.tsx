"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { BadgeArt } from "@/components/profile/badges";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { BADGES, type Badge } from "@/lib/validation/details";
import { saveBadges } from "../actions";
import { usePageId } from "../page-context";

/** The badges this page has unlocked, each one a toggle between equipped and taken off. */
export function BadgeLocker({ owned, hidden }: { owned: Badge[]; hidden: Badge[] }) {
  const pageId = usePageId();
  const [off, setOff] = useState(hidden);
  const [saved, setSaved] = useState(hidden);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dirty = JSON.stringify([...off].sort()) !== JSON.stringify([...saved].sort());
  const equipped = owned.filter((b) => !off.includes(b));
  const toggle = (b: Badge) => {
    setJustSaved(false);
    setOff(off.includes(b) ? off.filter((x) => x !== b) : [...off, b]);
  };

  return (
    <Glass as="section" prism aria-labelledby="your-badges" className="p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="your-badges" className="font-medium">
          Your badges
        </h2>
        <p className="font-mono text-xs text-ink-400 tabular-nums" aria-live="polite">
          {equipped.length} of {owned.length} equipped
        </p>
      </div>

      {owned.length ? (
        <form
          className="mt-4 grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            start(async () => {
              const res = await saveBadges(pageId, { hiddenBadges: off });
              if (!res.ok) return setError(res.error);
              setSaved(off);
              setJustSaved(true);
            });
          }}
        >
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-2">
            {owned.map((b) => {
              const on = !off.includes(b);
              return (
                <li key={b}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(b)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors",
                      on
                        ? "border-[color-mix(in_oklab,var(--accent)_50%,transparent)] bg-white/[0.06]"
                        : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]",
                    )}
                  >
                    <BadgeArt
                      badge={b}
                      className={cn(
                        "size-8 shrink-0 drop-shadow-[0_2px_4px_rgb(0_0_0/0.35)] transition-opacity",
                        !on && "opacity-40 grayscale",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink-100">
                        {BADGES[b].label}
                      </span>
                      <span className="block text-xs text-ink-400">
                        {on ? "Equipped" : "Not shown"}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border",
                        on
                          ? "border-transparent bg-(--accent) text-ink-950"
                          : "border-white/20 text-transparent",
                      )}
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4">
            <p className="mr-auto flex min-h-6 items-center gap-1.5 text-sm text-ink-400">
              On your page:
              {equipped.length ? (
                <span className="inline-flex items-center gap-1">
                  {equipped.map((b) => (
                    <BadgeArt key={b} badge={b} className="size-5" />
                  ))}
                </span>
              ) : (
                <span className="text-ink-300">no badges</span>
              )}
            </p>
            {justSaved && !dirty ? (
              <span role="status" className="text-sm text-success">
                Saved
              </span>
            ) : null}
            <Button type="submit" size="sm" disabled={!dirty || pending}>
              {pending ? "Saving…" : "Save badges"}
            </Button>
          </div>
          {error ? <Alert>{error}</Alert> : null}
        </form>
      ) : (
        <p className="mt-3 text-sm text-ink-400">
          You haven&apos;t unlocked any badges yet. See how to get them below.
        </p>
      )}
    </Glass>
  );
}
