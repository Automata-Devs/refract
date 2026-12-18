import { BadgeCheck, Crown, Handshake, Sparkles, type LucideIcon } from "lucide-react";
import { BADGES, type Badge } from "@/lib/validation/details";

const ICONS: Record<Badge, LucideIcon> = {
  staff: Crown,
  verified: BadgeCheck,
  early: Sparkles,
  partner: Handshake,
};

/** Staff-granted badges, shown after the name. Each has a visible tooltip and an accessible name. */
export function Badges({ badges }: { badges: Badge[] }) {
  if (badges.length === 0) return null;
  return (
    <ul className="inline-flex items-center gap-1 align-middle" aria-label="Badges">
      {badges.map((b) => {
        const Icon = ICONS[b];
        return (
          <li key={b} className="group relative">
            <span
              role="img"
              aria-label={BADGES[b].label}
              title={BADGES[b].label}
              tabIndex={0}
              className="grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              style={{ color: BADGES[b].color }}
            >
              <Icon className="size-[1.15rem] drop-shadow-[0_0_6px_currentColor]" aria-hidden />
            </span>
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md border border-(--p-border) bg-(--p-surface) px-2 py-1 text-[0.6875rem] font-medium whitespace-nowrap text-(--p-text) opacity-0 backdrop-blur-md transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
            >
              {BADGES[b].label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
