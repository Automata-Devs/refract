import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { billing } from "@/config/billing";
import { limit } from "@/config/plans";
import { USERNAME_MAX } from "@/lib/validation/username";
import { billingActive, planOf } from "./billing";

/**
 * How long a username or page address someone can pick: 20 characters on the free plan, 50 with
 * Refract Prism (everything, while Refract Prism isn't on sale). New sign-ups count as free. Names that are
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

const DAY = 24 * 60 * 60 * 1000;
/** Username changes: at most `perWindow` in `windowDays`, and `cooldownDays` between two. */
export const RENAME_LIMIT = { perWindow: 3, windowDays: 30, cooldownDays: 7 } as const;
export const RENAME_ACTION = "account.rename_username";

export type RenameStatus = {
  /** Changes left in the current window. */
  left: number;
  /** When the next change is allowed, or null when it is allowed now. */
  nextAt: Date | null;
};

/** How many username changes the account has left, and when the next one opens. */
export async function renameStatus(userId: string, now = Date.now()): Promise<RenameStatus> {
  const since = new Date(now - RENAME_LIMIT.windowDays * DAY);
  const rows = await db()
    .select({ at: auditLog.createdAt })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, userId),
        eq(auditLog.action, RENAME_ACTION),
        gt(auditLog.createdAt, since),
      ),
    )
    .orderBy(asc(auditLog.createdAt));
  const left = Math.max(0, RENAME_LIMIT.perWindow - rows.length);
  const last = rows.at(-1)?.at.getTime();
  const waits = [
    // The cooldown after the last change.
    last ? last + RENAME_LIMIT.cooldownDays * DAY : 0,
    // All used: the oldest one in the window has to drop out.
    left === 0 && rows[0] ? rows[0].at.getTime() + RENAME_LIMIT.windowDays * DAY : 0,
  ];
  const next = Math.max(...waits);
  return { left, nextAt: next > now ? new Date(next) : null };
}
