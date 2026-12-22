import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profile } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import { dailySalt } from "./analytics";
import { env } from "@/lib/env";
import { kv } from "./kv";
import { hashLinkPassword, verifyLinkPassword } from "./link-access";
import { ownedBy, type PageRef } from "./profiles";

/*
 * Refract Prism: a whole page behind a password. The salted hash sits in profile.details.lock,
 * which readExtras never returns, so it can't reach a browser. A visitor who knows the password
 * gets a cookie signed with the server secret and the password's salt: changing the password
 * signs everyone out.
 */

type Lock = { type: "password"; salt: string; hash: string };

export const readLock = (details: unknown): Lock | null => {
  const lock = (details as { lock?: Partial<Lock> } | null)?.lock;
  return lock?.type === "password" && lock.salt && lock.hash ? (lock as Lock) : null;
};

export const lockCookie = (profileId: string) => `rf_unlock_${profileId.replaceAll("-", "")}`;
export const UNLOCK_DAYS = 7;

const enc = new TextEncoder();
async function sign(profileId: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(`page-unlock:${env().BETTER_AUTH_SECRET}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${profileId}:${salt}`));
  return Buffer.from(sig).toString("base64url");
}

/** The cookie value that opens this page for a week. */
export const unlockToken = (profileId: string, lock: Lock) => sign(profileId, lock.salt);

export async function unlocked(profileId: string, lock: Lock, cookie: string | undefined) {
  if (!cookie) return false;
  const want = await sign(profileId, lock.salt);
  if (cookie.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= cookie.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export const checkPagePassword = (lock: Lock, password: string) =>
  verifyLinkPassword({ lock }, password);

/** Per visitor and page: 8 tries per 15 minutes, keyed by a salted hash, never the IP. */
export async function pageAttemptAllowed(ip: string, profileId: string) {
  const store = await kv("CACHE");
  const key = `unlock-page:${await visitorHash([await dailySalt(), ip, profileId])}`;
  const used = Number((await store.get(key, "text")) ?? 0);
  if (used >= 8) return false;
  await store.put(key, String(used + 1), { expirationTtl: 15 * 60 });
  return true;
}

/** Sets a new password, or removes the lock with null. */
export async function setPageLock(page: PageRef, password: string | null) {
  const value = password
    ? sql`jsonb_set(${profile.details}, '{lock}', ${JSON.stringify(await hashLinkPassword(password))}::jsonb)`
    : sql`${profile.details} - 'lock'`;
  await db().update(profile).set({ details: value }).where(ownedBy(page));
}

/** A page's lock, server side only. Never pass the result to a client component. */
export async function getPageLock(profileId: string) {
  const [row] = await db()
    .select({ details: profile.details })
    .from(profile)
    .where(eq(profile.id, profileId))
    .limit(1);
  return readLock(row?.details);
}
