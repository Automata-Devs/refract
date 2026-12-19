import { joinedInEarlyAccess } from "@/config/early-access";
import {
  BADGE_IDS,
  type Badge,
  type EarnedBadge,
  type GrantedBadge,
  type ProfileExtras,
  type TeamBadge,
} from "@/lib/validation/details";

const VIEW_TIERS: [number, EarnedBadge][] = [
  [1_000_000, "views1m"],
  [100_000, "views100k"],
  [10_000, "views10k"],
  [1_000, "views1k"],
];

/** Whole years between two dates, counted the way birthdays are. */
export function fullYears(from: Date, to: Date) {
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  const before =
    to.getUTCMonth() < from.getUTCMonth() ||
    (to.getUTCMonth() === from.getUTCMonth() && to.getUTCDate() < from.getUTCDate());
  if (before) years -= 1;
  return Math.max(0, years);
}

/**
 * Badges a page earns on its own: Early supporter for accounts made during early access, the
 * highest view milestone (only when the owner shows their view count, so a hidden count isn't
 * given away) and the highest anniversary.
 */
export function earnedBadges({
  viewCount,
  showViews,
  joinedAt,
  now = new Date(),
}: {
  viewCount?: number;
  showViews?: boolean;
  joinedAt?: string | Date | null;
  now?: Date;
}): EarnedBadge[] {
  const out: EarnedBadge[] = [];
  if (joinedInEarlyAccess(joinedAt)) out.push("early");
  if (showViews && viewCount !== undefined) {
    const tier = VIEW_TIERS.find(([min]) => viewCount >= min);
    if (tier) out.push(tier[1]);
  }
  if (joinedAt) {
    const years = fullYears(new Date(joinedAt), now);
    if (years >= 3) out.push("year3");
    else if (years === 2) out.push("year2");
    else if (years === 1) out.push("year1");
  }
  return out;
}

export type BadgeSource = {
  /** From the owner's role: see `roleBadges`. */
  team?: TeamBadge[];
  /** From `profile.badges`. */
  granted: GrantedBadge[];
  extras?: Pick<ProfileExtras, "showViews" | "hiddenBadges">;
  viewCount?: number;
  joinedAt?: string | Date | null;
  now?: Date;
};

/** Every badge the page has, equipped or not, in catalogue order. */
export function ownedBadges(input: BadgeSource): Badge[] {
  const has = new Set<Badge>([
    ...(input.team ?? []),
    ...input.granted,
    ...earnedBadges({ ...input, showViews: input.extras?.showViews ?? false }),
  ]);
  return BADGE_IDS.filter((b) => has.has(b));
}

/** What a visitor sees after the name: every badge the owner has, minus the ones they took off. */
export function shownBadges(input: BadgeSource): Badge[] {
  const off = new Set(input.extras?.hiddenBadges ?? []);
  return ownedBadges(input).filter((b) => !off.has(b));
}

/**
 * Badges that can show next to someone's name in messages, highest first. Team and trust badges
 * before community ones; everything else only shows on their page.
 */
export const NAME_BADGES: Badge[] = [
  "founder",
  "admin",
  "moderator",
  "support",
  "verifiedorg",
  "verified",
  "partner",
  "developer",
  "helper",
  "translator",
  "bughunter",
  "ambassador",
  "tester",
];

/** The one badge next to their name: their highest that qualifies and that they haven't taken off. */
export function nameBadge(input: {
  team: TeamBadge[];
  granted: GrantedBadge[];
  hidden?: Badge[];
}): Badge | null {
  const has = new Set<Badge>([...input.team, ...input.granted]);
  const off = new Set(input.hidden ?? []);
  return NAME_BADGES.find((b) => has.has(b) && !off.has(b)) ?? null;
}
