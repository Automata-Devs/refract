import "server-only";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimit } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import { env } from "@/lib/env";

/*
 * When a login needs Cloudflare's check: after a few wrong passwords for the same account, or more
 * of them from the same network. Most people never see it.
 *
 * The counts share Better Auth's rate_limit table under hashed keys. `lastRequest` holds when a
 * count runs out, so Better Auth's own clean-up removes them once they're of no use.
 */

const WINDOW_MS = 15 * 60_000;
export const ACCOUNT_TRIES = 3;
export const NETWORK_TRIES = 10;

const hashed = (kind: string, value: string) =>
  visitorHash([env().BETTER_AUTH_SECRET, kind, value]).then((h) => `login-fail:${kind}:${h}`);

const accountKey = (name: string) => hashed("account", name.trim().toLowerCase());
const networkKey = (ip: string) => hashed("network", ip);

export async function loginNeedsCheck(name: string, ip: string | null) {
  const [account, network] = await Promise.all([accountKey(name), ip ? networkKey(ip) : null]);
  const over = (key: string, tries: number) =>
    and(eq(rateLimit.key, key), sql`${rateLimit.count} >= ${tries}`);
  const [row] = await db()
    .select({ key: rateLimit.key })
    .from(rateLimit)
    .where(
      and(
        gt(rateLimit.lastRequest, Date.now()),
        or(over(account, ACCOUNT_TRIES), network ? over(network, NETWORK_TRIES) : undefined),
      ),
    )
    .limit(1);
  return !!row;
}

export async function loginFailed(name: string, ip: string | null) {
  const keys = await Promise.all([accountKey(name), ...(ip ? [networkKey(ip)] : [])]);
  const now = Date.now();
  const until = now + WINDOW_MS;
  await db()
    .insert(rateLimit)
    .values(keys.map((key) => ({ id: crypto.randomUUID(), key, count: 1, lastRequest: until })))
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} > ${now} then ${rateLimit.count} + 1 else 1 end`,
        lastRequest: until,
      },
    });
}

/** The right password: the account's count starts over. The network's stays, it may be a bot's. */
export async function loginWorked(name: string) {
  await db()
    .delete(rateLimit)
    .where(inArray(rateLimit.key, [await accountKey(name)]));
}
