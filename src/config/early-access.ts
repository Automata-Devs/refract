import { legal } from "./legal";
import { socials } from "./socials";

/**
 * Refract is in early access. While it runs, the site wears a Beta tag and everyone who signs up
 * gets the Early supporter badge. To end it, set `endedAt` to the moment it closed (an ISO date);
 * accounts made before then keep the badge.
 *
 * `closed` makes it a closed beta: new accounts need an invite code, and everyone else can join
 * the waitlist. Existing accounts sign in as normal. `discordInvite` is the community server
 * people can join for news and early invites: set it in config/socials.ts. The button only shows
 * once it's set.
 */
export const earlyAccess = {
  endedAt: null as string | null,
  closed: true,
  discordInvite: socials.discord,
} as const;

export const inEarlyAccess = (): boolean => earlyAccess.endedAt === null;

/** Sign-ups need an invite code. */
export const inClosedBeta = (): boolean => earlyAccess.closed;

/** Accounts created before early access ended (or while it's still running). */
export function joinedInEarlyAccess(joinedAt: string | Date | null | undefined): boolean {
  if (!joinedAt) return false;
  if (earlyAccess.endedAt === null) return true;
  return new Date(joinedAt).getTime() < new Date(earlyAccess.endedAt).getTime();
}

/** Where beta feedback goes. */
export const feedbackHref = legal.contactEmail
  ? `mailto:${legal.contactEmail}?subject=${encodeURIComponent("Refract beta feedback")}`
  : null;
