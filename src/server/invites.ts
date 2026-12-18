import "server-only";
import { and, count, desc, eq, gt, ilike, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { invite, waitlist } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import { dailySalt } from "./analytics";
import { audit } from "./audit";
import { kv } from "./kv";

/** The httpOnly cookie that carries an invite code from /invite to account creation. */
export const INVITE_COOKIE = "refract_invite";
export const INVITE_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

// No 0/O, 1/I/L: codes get read out loud and typed from screenshots.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** `RFR-XXXX-XXXX`: about 40 bits of randomness, and wrong guesses at /invite are rate limited. */
export function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
  return `RFR-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Upper-cases and trims what people paste, so "rfr-abcd-efgh " still works. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(code) ? code : null;
}

const usable = (now = new Date()) =>
  and(
    isNull(invite.revokedAt),
    lt(invite.uses, invite.maxUses),
    or(isNull(invite.expiresAt), gt(invite.expiresAt, now)),
  );

/** Whether the code can still create an account. Doesn't use it up. */
export async function inviteIsValid(raw: unknown): Promise<boolean> {
  const code = normalizeCode(raw);
  if (!code) return false;
  const [row] = await db()
    .select({ code: invite.code })
    .from(invite)
    .where(and(eq(invite.code, code), usable()))
    .limit(1);
  return !!row;
}

/**
 * Uses up one place on the code, atomically: two people racing for the last place can't both
 * get it. Returns false when the code is unknown, revoked, expired or full.
 */
export async function consumeInvite(raw: unknown): Promise<boolean> {
  const code = normalizeCode(raw);
  if (!code) return false;
  const rows = await db()
    .update(invite)
    .set({ uses: sql`${invite.uses} + 1` })
    .where(and(eq(invite.code, code), usable()))
    .returning({ code: invite.code });
  return rows.length > 0;
}

/**
 * Wrong codes per IP per day before /invite stops checking: plenty for typos, useless for
 * guessing. Valid codes don't count, so people with a real invite are never held up.
 */
const BAD_CODES_PER_DAY = 10;

const ipKey = async (bucket: string, ip: string) =>
  `${bucket}:${await visitorHash([await dailySalt(), ip])}`;

export async function inviteGuessingBlocked(ip: string): Promise<boolean> {
  const store = await kv("CACHE");
  return (
    Number((await store.get(await ipKey("bad-invites", ip), "text")) ?? 0) >= BAD_CODES_PER_DAY
  );
}

export async function recordBadInvite(ip: string): Promise<void> {
  const store = await kv("CACHE");
  const key = await ipKey("bad-invites", ip);
  const used = Number((await store.get(key, "text")) ?? 0);
  await store.put(key, String(used + 1), { expirationTtl: 86_400 });
}

/** A few waitlist joins per IP per day, so nobody can fill the list with junk. */
export async function waitlistJoinAllowed(ip: string): Promise<boolean> {
  const store = await kv("CACHE");
  const key = await ipKey("waitlist-joins", ip);
  const used = Number((await store.get(key, "text")) ?? 0);
  if (used >= 5) return false;
  await store.put(key, String(used + 1), { expirationTtl: 86_400 });
  return true;
}

/** Adds someone to the waitlist. Joining twice is a no-op, so the answer never reveals who's on it. */
export async function joinWaitlist(input: { email: string; username: string }): Promise<void> {
  await db()
    .insert(waitlist)
    .values({ email: input.email.trim().toLowerCase(), username: input.username })
    .onConflictDoNothing({ target: waitlist.email });
}

// ---------------------------------------------------------------------------------------------
// Admin console

export async function createInvites(
  actorId: string,
  input: { count: number; maxUses: number; note: string; expiresInDays: number | null },
): Promise<string[]> {
  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 86_400_000)
    : null;
  const rows = Array.from({ length: input.count }, () => ({
    code: generateCode(),
    maxUses: input.maxUses,
    note: input.note,
    createdBy: actorId,
    expiresAt,
  }));
  const created = await db().insert(invite).values(rows).returning({ code: invite.code });
  await audit(actorId, "invite.create", undefined, {
    count: created.length,
    maxUses: input.maxUses,
    note: input.note,
  });
  return created.map((r) => r.code);
}

export async function revokeInvite(actorId: string, code: string): Promise<boolean> {
  const rows = await db()
    .update(invite)
    .set({ revokedAt: new Date() })
    .where(and(eq(invite.code, code), isNull(invite.revokedAt)))
    .returning({ code: invite.code });
  if (rows.length) await audit(actorId, "invite.revoke", { type: "invite", id: code });
  return rows.length > 0;
}

export type InviteRow = typeof invite.$inferSelect & { creator: string | null };

export async function listInvites(limit = 100): Promise<InviteRow[]> {
  const rows = await db().execute<{
    code: string;
    note: string;
    max_uses: number;
    uses: number;
    created_by: string | null;
    expires_at: string | null;
    revoked_at: string | null;
    created_at: string;
    creator: string | null;
  }>(sql`
    select i.*, u.username as creator
    from invite i left join "user" u on u.id = i.created_by
    order by i.created_at desc
    limit ${limit}
  `);
  return rows.rows.map((r) => ({
    code: r.code,
    note: r.note,
    maxUses: r.max_uses,
    uses: r.uses,
    createdBy: r.created_by,
    expiresAt: r.expires_at ? new Date(r.expires_at) : null,
    revokedAt: r.revoked_at ? new Date(r.revoked_at) : null,
    createdAt: new Date(r.created_at),
    creator: r.creator,
  }));
}

export function inviteStatus(
  row: Pick<InviteRow, "revokedAt" | "expiresAt" | "uses" | "maxUses">,
  now = new Date(),
): "active" | "used" | "expired" | "revoked" {
  if (row.revokedAt) return "revoked";
  if (row.uses >= row.maxUses) return "used";
  if (row.expiresAt && row.expiresAt <= now) return "expired";
  return "active";
}

export const WAITLIST_FILTERS = ["waiting", "invited", "all"] as const;
export type WaitlistFilter = (typeof WAITLIST_FILTERS)[number];

export async function listWaitlist({
  q,
  filter,
  page,
  pageSize = 50,
}: {
  q: string;
  filter: WaitlistFilter;
  page: number;
  pageSize?: number;
}) {
  const where = and(
    q ? or(ilike(waitlist.email, `%${q}%`), ilike(waitlist.username, `%${q}%`)) : undefined,
    filter === "waiting"
      ? isNull(waitlist.invitedAt)
      : filter === "invited"
        ? sql`${waitlist.invitedAt} is not null`
        : undefined,
  );
  const [rows, [total]] = await Promise.all([
    db()
      .select()
      .from(waitlist)
      .where(where)
      // Oldest first while waiting: first come, first served.
      .orderBy(filter === "waiting" ? waitlist.createdAt : desc(waitlist.createdAt))
      .limit(pageSize)
      .offset(page * pageSize),
    db().select({ n: count() }).from(waitlist).where(where),
  ]);
  return { rows, total: total?.n ?? 0 };
}

export async function waitlistCounts() {
  const [row] = await db()
    .select({
      waiting: sql<number>`count(*) filter (where ${waitlist.invitedAt} is null)`.mapWith(Number),
      invited: sql<number>`count(*) filter (where ${waitlist.invitedAt} is not null)`.mapWith(
        Number,
      ),
    })
    .from(waitlist);
  return { waiting: row?.waiting ?? 0, invited: row?.invited ?? 0 };
}

/** Creates a single-use code for one waitlist entry and marks it invited. */
export async function inviteFromWaitlist(
  actorId: string,
  id: string,
): Promise<{ email: string; username: string; code: string } | null> {
  const [entry] = await db().select().from(waitlist).where(eq(waitlist.id, id)).limit(1);
  if (!entry) return null;
  const [code] = await createInvites(actorId, {
    count: 1,
    maxUses: 1,
    note: "Waitlist invite",
    expiresInDays: 30,
  });
  await db()
    .update(waitlist)
    .set({ invitedAt: new Date(), inviteCode: code })
    .where(eq(waitlist.id, id));
  await audit(actorId, "waitlist.invite", { type: "waitlist", id });
  return { email: entry.email, username: entry.username, code: code! };
}

export async function removeFromWaitlist(actorId: string, id: string): Promise<boolean> {
  const rows = await db()
    .delete(waitlist)
    .where(eq(waitlist.id, id))
    .returning({ id: waitlist.id });
  if (rows.length) await audit(actorId, "waitlist.remove", { type: "waitlist", id });
  return rows.length > 0;
}

/** The link an invite email or a copied invite points at. */
export function inviteUrl(origin: string, code: string, username = ""): string {
  const url = new URL("/invite", origin);
  url.searchParams.set("code", code);
  if (username) url.searchParams.set("username", username);
  return url.toString();
}
