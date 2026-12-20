import "server-only";
import { billing } from "@/config/billing";
import { limit } from "@/config/plans";
import { USERNAME_MAX } from "@/lib/validation/username";
import { billingActive, planOf } from "./billing";

/**
 * How long a username or page address someone can pick: 20 characters on the free plan, 50 with
 * Refract+ (everything, while Refract+ isn't on sale). New sign-ups count as free. Names that are
 * already longer are kept; this only applies when picking one.
 */
export const usernameMax = (u?: { plan?: string | null }) =>
  limit(planOf(u ?? { plan: "free" }), "usernameLength");

/** Null when the name fits the person's plan, or the message to show. */
export function lengthProblem(name: string, u?: { plan?: string | null }): string | null {
  const max = usernameMax(u);
  if (name.length <= max) return null;
  return billingActive() && max < USERNAME_MAX
    ? `Use at most ${max} characters, or up to ${USERNAME_MAX} with ${billing.name}.`
    : `Use at most ${max} characters.`;
}
