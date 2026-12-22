import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { block } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import { dailySalt } from "./analytics";
import { kv } from "./kv";

/*
 * Link passwords protect a link, not an account, so PBKDF2 from Web Crypto (fast on Workers, no
 * dependency) with a per-link salt is enough, together with the attempt limit below.
 */
const ITERATIONS = 20_000;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashLinkPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { type: "password" as const, salt: b64(salt), hash: b64(await derive(password, salt)) };
}

export async function verifyLinkPassword(data: unknown, password: string) {
  const lock = (data as { lock?: { type?: string; salt?: string; hash?: string } } | null)?.lock;
  if (lock?.type !== "password" || !lock.salt || !lock.hash) return false;
  const got = await derive(password, unb64(lock.salt));
  const want = unb64(lock.hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

const TRIES = 8;
const FREE_TRIES = 3;
const WINDOW_S = 15 * 60;

/**
 * A password try on a locked link or page, per visitor: from the fourth in 15 minutes it takes
 * Cloudflare's check, and after eight nothing is accepted for a while. Keyed by a salted hash,
 * never the IP. `askNext` says whether the try after this one needs the check.
 */
export async function passwordTry(
  what: "unlock" | "unlock-page",
  ip: string,
  id: string,
  human: () => Promise<boolean>,
): Promise<{ ok: true; askNext: boolean } | { ok: false; reason: "limit" | "check" }> {
  const store = await kv("CACHE");
  const key = `${what}:${await visitorHash([await dailySalt(), ip, id])}`;
  const used = Number((await store.get(key, "text")) ?? 0);
  if (used >= TRIES) return { ok: false, reason: "limit" };
  if (used >= FREE_TRIES && !(await human())) return { ok: false, reason: "check" };
  await store.put(key, String(used + 1), { expirationTtl: WINDOW_S });
  return { ok: true, askNext: used + 1 >= FREE_TRIES };
}

/**
 * Counts a click against a link's limit. Atomic, so two visitors can't both take the last click.
 * Returns false when the limit is used up. Only call it for links that have a limit.
 */
export async function claimClick(blockId: string) {
  const rows = await db()
    .update(block)
    .set({
      data: sql`jsonb_set(${block.data}, '{clicks}', to_jsonb(coalesce((${block.data}->>'clicks')::int, 0) + 1))`,
    })
    .where(
      and(
        eq(block.id, blockId),
        sql`${block.data} ? 'maxClicks'`,
        sql`coalesce((${block.data}->>'clicks')::int, 0) < (${block.data}->>'maxClicks')::int`,
      ),
    )
    .returning({ id: block.id });
  return rows.length > 0;
}

type AccessInput = {
  lock: "none" | "password" | "age";
  password: string;
  maxClicks: number | null;
  resetClicks: boolean;
  code: string;
  utm: { source: string; medium: string; campaign: string } | null;
};

/** The block data after applying new settings. A blank password keeps the current one. */
export async function applyLinkAccess(
  existing: Record<string, unknown>,
  input: AccessInput,
): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; field: string; error: string }
> {
  const next: Record<string, unknown> = { ...existing };
  const current = existing.lock as { type?: string; hash?: string } | undefined;
  if (input.lock === "password") {
    if (input.password) next.lock = await hashLinkPassword(input.password);
    else if (current?.type !== "password" || !current.hash) {
      return { ok: false, field: "password", error: "Choose a password for this link" };
    }
  } else if (input.lock === "age") next.lock = { type: "age" };
  else delete next.lock;

  if (input.maxClicks === null) {
    delete next.maxClicks;
    delete next.clicks;
  } else {
    next.maxClicks = input.maxClicks;
    if (input.resetClicks || typeof next.clicks !== "number") next.clicks = 0;
  }
  if (input.code) next.code = input.code;
  else delete next.code;
  if (input.utm && Object.values(input.utm).some(Boolean)) next.utm = input.utm;
  else delete next.utm;
  return { ok: true, data: next };
}

/** The link a short code points to, if any. */
export async function blockIdForCode(code: string) {
  const [row] = await db()
    .select({ id: block.id })
    .from(block)
    .where(
      and(sql`${block.data} ? 'code'`, sql`lower(${block.data}->>'code') = ${code.toLowerCase()}`),
    )
    .limit(1);
  return row?.id ?? null;
}
