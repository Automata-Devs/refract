import { legal } from "./legal";

/**
 * Refract is in early access: a public beta. While it runs, the site wears a Beta tag and everyone
 * who signs up gets the Early supporter badge. To end it, set `endedAt` to the moment it closed
 * (an ISO date); accounts made before then keep the badge.
 */
export const earlyAccess = {
  endedAt: null as string | null,
} as const;

export const inEarlyAccess = (): boolean => earlyAccess.endedAt === null;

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
