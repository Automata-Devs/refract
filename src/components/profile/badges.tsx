import { useId } from "react";
import { BADGES, type Badge } from "@/lib/validation/details";
import { BADGE_ART } from "./badge-art";

/** One badge's drawing. The art is our own static markup, never user input. */
export function BadgeArt({ badge, className }: { badge: Badge; className?: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: BADGE_ART[badge](`b${id}`) }}
    />
  );
}

/** Badges shown after the name. Each has a visible tooltip saying what it means, and an accessible name. */
export function Badges({ badges }: { badges: Badge[] }) {
  if (badges.length === 0) return null;
  return (
    // Wraps onto more lines rather than running past the card, following the header's alignment.
    <ul
      className="flex max-w-full min-w-0 flex-wrap items-center [justify-content:inherit] gap-1 align-middle"
      aria-label="Badges"
    >
      {badges.map((b) => (
        <li key={b} className="group relative">
          <span
            role="img"
            aria-label={`${BADGES[b].label}: ${BADGES[b].about}`}
            tabIndex={0}
            className="grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
          >
            <BadgeArt
              badge={b}
              className="size-5 drop-shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform group-hover:scale-110 motion-reduce:transition-none"
            />
          </span>
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 w-max max-w-52 -translate-x-1/2 rounded-md border border-(--p-border) bg-(--p-surface) px-2 py-1 text-center text-[0.6875rem] leading-snug text-(--p-text) opacity-0 backdrop-blur-md transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          >
            <span className="block font-semibold">{BADGES[b].label}</span>
            <span className="block opacity-75">{BADGES[b].about}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
