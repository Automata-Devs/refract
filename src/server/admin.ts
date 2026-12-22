import "server-only";
import { disconnect } from "./realtime";
import { heardFromOf } from "./heard-from";
import { tellOnDiscord } from "./discord-notice";
import { EnforcementError, issueAction, notifyOutcome, reverse, syncBan } from "./enforcement";
import { applyFix } from "./fixes";
import { actionTitle, type AccountAction, type FixAction } from "@/lib/moderation";
import type { ReportReason } from "@/lib/validation/report";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db } from "@/db";
import {
  account,
  auditLog,
  block,
  modAction,
  profile,
  report,
  session,
  subscription,
  twoFactor,
  user,
} from "@/db/schema";
import { generateRandomString, hashPassword } from "better-auth/crypto";
import { asRole, isAdmin, isOwner, isStaff, type Role } from "@/lib/roles";
import { readBadges } from "@/lib/validation/details";
import { deleteMedia, mediaKeysOf } from "./media";
import { deleteShareImages } from "./share-image";

/*
 * Staff tools. Every function here assumes the caller already checked `requireStaff()` (or
 * `requireAdmin()` for admin-only ones, see app/admin/actions.ts); every change writes an
 * audit_log row in the same batch, so a change and its record can't diverge.
 */

export const PAGE_SIZE = 40;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------------------------------------------------------------------------------------------
// Overview

export async function overview() {
  const [[users], [pages], [reports], [links], events, series, [uploads]] = await db().batch([
    db()
      .select({
        total: count(),
        day: sql<number>`count(*) filter (where ${user.createdAt} > now() - interval '1 day')::int`,
        week: sql<number>`count(*) filter (where ${user.createdAt} > now() - interval '7 days')::int`,
        month: sql<number>`count(*) filter (where ${user.createdAt} > now() - interval '30 days')::int`,
        verified: sql<number>`count(*) filter (where ${user.emailVerified})::int`,
        banned: sql<number>`count(*) filter (where ${user.banned})::int`,
        staff: sql<number>`count(*) filter (where ${user.role} in ('moderator', 'admin', 'owner'))::int`,
      })
      .from(user),
    db()
      .select({
        total: count(),
        published: sql<number>`count(*) filter (where ${profile.published})::int`,
        suspended: sql<number>`count(*) filter (where ${profile.suspendedAt} is not null)::int`,
        views: sql<number>`coalesce(sum(${profile.viewCount}), 0)::float8`,
      })
      .from(profile),
    db()
      .select({
        open: sql<number>`count(*) filter (where ${report.status} = 'open')::int`,
        week: sql<number>`count(*) filter (where ${report.createdAt} > now() - interval '7 days')::int`,
      })
      .from(report),
    db()
      .select({
        total: count(),
        flagged: sql<number>`count(*) filter (where ${block.safety} = 'flagged')::int`,
        unchecked: sql<number>`count(*) filter (where ${block.safety} = 'unchecked')::int`,
      })
      .from(block)
      .where(isNotNull(block.url)),
    db().execute<{ views: number; clicks: number }>(sql`
      select count(*) filter (where type = 'view')::int as views,
             count(*) filter (where type = 'click')::int as clicks
      from event where created_at > now() - interval '7 days'`),
    db().execute<{ day: string; signups: number; views: number }>(sql`
      select to_char(d, 'YYYY-MM-DD') as day,
        (select count(*) from "user" u
          where u.created_at >= d and u.created_at < d + interval '1 day')::int as signups,
        (select count(*) from event e where e.type = 'view'
          and e.created_at >= d and e.created_at < d + interval '1 day')::int as views
      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
      order by d`),
    db()
      .select({ week: count() })
      .from(auditLog)
      .where(
        and(
          inArray(auditLog.action, ["media.upload", "avatar.upload"]),
          sql`${auditLog.createdAt} > now() - interval '7 days'`,
        ),
      ),
  ]);
  return {
    users,
    pages: { ...pages, views: Number(pages.views) },
    reports,
    links,
    events: events.rows[0] ?? { views: 0, clicks: 0 },
    series: series.rows,
    uploads,
  };
}

/**
 * Refract Prism at a glance: who has it, and the purchases mirrored from Polar. Counts only:
 * amounts, fees and tax live in Polar, so nothing here pretends to be revenue.
 */
export async function prismNumbers() {
  const [[owners], [orders]] = await db().batch([
    db()
      .select({
        total: sql<number>`count(*) filter (where ${user.plan} = 'plus')::int`,
        gifted: sql<number>`count(*) filter (where ${user.planGift})::int`,
      })
      .from(user),
    db()
      .select({
        paid: sql<number>`count(*) filter (where ${subscription.status} in ('paid', 'partially_refunded', 'active', 'trialing', 'past_due'))::int`,
        month: sql<number>`count(*) filter (where ${subscription.status} in ('paid', 'partially_refunded', 'active', 'trialing', 'past_due') and ${subscription.createdAt} > now() - interval '30 days')::int`,
        refunded: sql<number>`count(*) filter (where ${subscription.status} = 'refunded')::int`,
        partly: sql<number>`count(*) filter (where ${subscription.status} = 'partially_refunded')::int`,
      })
      .from(subscription),
  ]);
  return { owners, orders };
}

// ---------------------------------------------------------------------------------------------
// Users

export const USER_FILTERS = ["all", "new", "prism", "unverified", "banned", "staff"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export async function listUsers({
  q,
  filter,
  page,
}: {
  q: string;
  filter: UserFilter;
  page: number;
}) {
  // "#12", "uid 12" or "12" also finds the account with that number.
  const uidQuery = /^(?:uid\s*)?#?\s*(\d{1,9})$/i.exec(q.trim());
  const where = and(
    q
      ? or(
          uidQuery ? eq(user.uid, Number(uidQuery[1])) : undefined,
          ilike(user.username, like(q)),
          ilike(user.email, like(q)),
          ilike(user.name, like(q)),
          eq(user.id, q),
        )
      : undefined,
    filter === "new" ? sql`${user.createdAt} > now() - interval '7 days'` : undefined,
    filter === "unverified" ? eq(user.emailVerified, false) : undefined,
    filter === "banned" ? eq(user.banned, true) : undefined,
    filter === "prism" ? eq(user.plan, "plus") : undefined,
    filter === "staff" ? inArray(user.role, ["support", "moderator", "admin", "owner"]) : undefined,
  );
  const [rows, [{ total }]] = await db().batch([
    db()
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        emailVerified: user.emailVerified,
        role: user.role,
        banned: user.banned,
        createdAt: user.createdAt,
        uid: user.uid,
        plan: user.plan,
        planGift: user.planGift,
        slug: profile.slug,
        published: profile.published,
        suspended: isNotNull(profile.suspendedAt),
        views: profile.viewCount,
      })
      .from(user)
      // One row per account: its first (username) page, even when it has more.
      .leftJoin(
        profile,
        eq(
          profile.id,
          sql`(select p2.id from ${profile} p2 where p2.user_id = ${user.id} order by p2.created_at limit 1)`,
        ),
      )
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(PAGE_SIZE)
      .offset(page * PAGE_SIZE),
    db().select({ total: count() }).from(user).where(where),
  ]);
  return { rows, total };
}

export async function getUserDetail(id: string) {
  const [[u], accounts, sessions, pages] = await db().batch([
    db().select().from(user).where(eq(user.id, id)).limit(1),
    db()
      .select({ provider: account.providerId, createdAt: account.createdAt })
      .from(account)
      .where(eq(account.userId, id)),
    db()
      .select({
        count: count(),
        lastActive: sql<Date | null>`max(${session.updatedAt})`,
      })
      .from(session)
      .where(and(eq(session.userId, id), sql`${session.expiresAt} > now()`)),
    db()
      .select({
        id: profile.id,
        slug: profile.slug,
        displayName: profile.displayName,
        bio: profile.bio,
        avatarKey: profile.avatarKey,
        bannerKey: profile.bannerKey,
        mediaBackground: sql<boolean>`(${profile.theme}->'background'->>'type') = 'media'`,
        published: profile.published,
        suspendedAt: profile.suspendedAt,
        badges: profile.badges,
        views: profile.viewCount,
        createdAt: profile.createdAt,
        blocks: sql<number>`(select count(*) from ${block} where ${block.profileId} = ${profile.id})::int`,
        flaggedLinks: sql<number>`(select count(*) from ${block} where ${block.profileId} = ${profile.id} and ${block.safety} = 'flagged')::int`,
      })
      .from(profile)
      .where(eq(profile.userId, id))
      .orderBy(asc(profile.createdAt)),
  ]);
  if (!u) return null;
  const pageIds = pages.map((p) => p.id);
  const targets = [id, ...pageIds];
  const [reports, history] = await db().batch([
    db()
      .select({
        id: report.id,
        reason: report.reason,
        status: report.status,
        decision: report.decision,
        createdAt: report.createdAt,
      })
      .from(report)
      .where(pageIds.length ? inArray(report.profileId, pageIds) : sql`false`)
      .orderBy(desc(report.createdAt))
      .limit(20),
    db()
      .select({
        id: auditLog.id,
        action: auditLog.action,
        actorId: auditLog.actorId,
        actor: user.username,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        metadata: auditLog.metadata,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(or(eq(auditLog.actorId, id), inArray(auditLog.targetId, targets)))
      .orderBy(desc(auditLog.createdAt))
      .limit(60),
  ]);
  return {
    user: u,
    heardFrom: await heardFromOf(id),
    accounts,
    sessions: sessions[0],
    pages: pages.map((p) => ({ ...p, badges: readBadges(p.badges) })),
    reports,
    history,
  };
}

type Guard = { ok: true } | { ok: false; error: string };

const roleOf = async (userId: string) =>
  (await db().select({ role: user.role }).from(user).where(eq(user.id, userId)))[0]?.role ?? null;

/** Who is acting, for checks that depend on their role. */
export type Actor = { id: string; role?: string | null };

/**
 * Staff can't suspend or delete themselves or other staff: remove the staff role first.
 * The owner can act on staff directly.
 */
export async function guardTarget(adminId: string, targetId: string): Promise<Guard> {
  if (adminId === targetId) return { ok: false, error: "You can't do this to your own account." };
  const [t] = await db().select({ role: user.role }).from(user).where(eq(user.id, targetId));
  if (!t) return { ok: false, error: "User not found." };
  if (isOwner(t.role)) return { ok: false, error: "This is the owner's account." };
  if (isStaff(t.role) && !isOwner(await roleOf(adminId)))
    return { ok: false, error: "Remove their staff role first." };
  return { ok: true };
}

const log = (
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {},
) => db().insert(auditLog).values({ actorId: adminId, action, targetType, targetId, metadata });

/**
 * A restriction made without a user report still needs a statement of reasons the owner can see
 * (DSA art. 17). It's stored as an actioned report so it shows in the owner's dashboard banner
 * and in the handled-reports list, with the same appeal route.
 */
const staffDecision = (
  adminId: string,
  values: { profileId: string; blockId?: string; statement: string; details?: string },
) =>
  db()
    .insert(report)
    .values({
      profileId: values.profileId,
      blockId: values.blockId ?? null,
      reason: "other",
      details: values.details ?? STAFF_DETAILS,
      status: "actioned",
      decision: values.statement,
      handledBy: adminId,
      handledAt: new Date(),
    });

export const STAFF_DETAILS = "Opened by Refract staff.";
export const MEDIA_REMOVED = "Refract staff removed an uploaded file.";

const run = (ops: BatchItem<"pg">[]) => db().batch(ops as [BatchItem<"pg">, ...BatchItem<"pg">[]]);

/** A warning or ban from the user's page, on the same ladder and record as report decisions. */
export async function banUser(
  adminId: string,
  userId: string,
  input: { action: AccountAction; rule: ReportReason; reason: string },
): Promise<Guard> {
  const g = await guardTarget(adminId, userId);
  if (!g.ok) return g;
  if (input.action === "none" || input.action === "note")
    return { ok: false, error: "Choose a warning or a ban." };
  await issueAction({
    userId,
    action: input.action,
    rule: input.rule,
    reason: input.reason,
    source: "staff",
    createdBy: adminId,
  });
  return { ok: true };
}

/** A fix to one part of their profile (username, name, bio, images), from the user's page. */
export async function fixProfile(
  adminId: string,
  userId: string,
  input: {
    action: FixAction;
    rule: ReportReason;
    reason: string;
    value?: string;
    profileId?: string;
  },
): Promise<Guard> {
  const g = await guardTarget(adminId, userId);
  if (!g.ok) return g;
  try {
    const id = await applyFix({ ...input, userId, source: "staff", createdBy: adminId });
    if (!id) return { ok: false, error: "There was nothing to change." };
  } catch (e) {
    if (e instanceof EnforcementError) return { ok: false, error: e.message };
    throw e;
  }
  return { ok: true };
}

/**
 * Removes one action from their record (a warning given by mistake, a fix that was wrong): it
 * stops counting as a strike, a ban lifts and a fixed field goes back. They're emailed.
 */
export async function removeAction(actor: Actor, actionId: string, note: string): Promise<Guard> {
  const [a] = await db().select().from(modAction).where(eq(modAction.id, actionId));
  if (!a) return { ok: false, error: "Action not found." };
  if (a.reversedAt) return { ok: false, error: "This was already removed." };
  if (a.userId === actor.id) return { ok: false, error: "This is about you." };
  if (a.kind === "ban" && !a.endsAt && !isAdmin(actor.role))
    return { ok: false, error: "Only an admin can remove a permanent ban." };
  await reverse(actor.id, actionId, note);
  await notifyOutcome(
    a.userId,
    "A moderation decision was removed",
    `We removed a decision from your account record: ${actionTitle(a)}. It no longer counts against you.\n\n${note}`,
  );
  return { ok: true };
}

/**
 * For what staff do to a page, a link or a file: nobody decides about their own, and other staff's
 * are for the owner. The owner may handle their own page (there is nobody above them).
 */
export async function guardContent(actor: Actor, ownerId: string | undefined): Promise<Guard> {
  if (!ownerId || (ownerId === actor.id && isOwner(actor.role))) return { ok: true };
  return guardTarget(actor.id, ownerId);
}

/** Who a page, a block or an uploaded file belongs to. */
export async function ownerOfContent(
  what: { profileId: string } | { blockId: string } | { mediaKey: string },
): Promise<string | undefined> {
  if ("profileId" in what) {
    const [p] = await db()
      .select({ userId: profile.userId })
      .from(profile)
      .where(eq(profile.id, what.profileId));
    return p?.userId;
  }
  if ("blockId" in what) {
    const [b] = await db()
      .select({ userId: profile.userId })
      .from(block)
      .innerJoin(profile, eq(profile.id, block.profileId))
      .where(eq(block.id, what.blockId));
    return b?.userId;
  }
  const [up] = await db()
    .select({ userId: auditLog.actorId })
    .from(auditLog)
    .where(
      and(
        inArray(auditLog.action, ["media.upload", "avatar.upload"]),
        eq(auditLog.targetId, what.mediaKey),
      ),
    )
    .limit(1);
  return up?.userId ?? undefined;
}

/** Lifts every ban in force: each is reversed (so it stops counting as a strike) with the note. */
export async function unbanUser(actor: Actor, userId: string, note: string): Promise<Guard> {
  const adminId = actor.id;
  if (userId === adminId) return { ok: false, error: "This is about you." };
  const bans = await db()
    .select({ id: modAction.id, endsAt: modAction.endsAt })
    .from(modAction)
    .where(
      and(
        eq(modAction.userId, userId),
        eq(modAction.kind, "ban"),
        isNull(modAction.reversedAt),
        or(isNull(modAction.endsAt), gt(modAction.endsAt, new Date())),
      ),
    );
  if (bans.some((b) => !b.endsAt) && !isAdmin(actor.role))
    return { ok: false, error: "Only an admin can remove a permanent ban." };
  for (const b of bans) await reverse(adminId, b.id, note || "Lifted by staff");
  // Older bans made before account actions existed have no record: clear the flag directly.
  await syncBan(userId);
  await run([log(adminId, "admin.unban", "user", userId, { note })]);
  if (bans.length)
    await tellOnDiscord(userId, {
      title: "Your ban was lifted",
      body: "Your account works as normal again.",
      tone: "info",
      button: { label: "Open your dashboard", path: "/dashboard" },
    });
  return { ok: true };
}

export async function revokeSessions(actor: Actor, userId: string): Promise<Guard> {
  if (actor.id !== userId) {
    const role = await roleOf(userId);
    if (isOwner(role)) return { ok: false, error: "This is the owner's account." };
    if (isStaff(role) && !isAdmin(actor.role))
      return { ok: false, error: "Only an admin can sign out other staff." };
  }
  await run([
    db().delete(session).where(eq(session.userId, userId)),
    log(actor.id, "admin.revoke_sessions", "user", userId),
  ]);
  await disconnect(userId);
  return { ok: true };
}

/** Accounts that sign in with a password. Accounts made only through a social login have none. */
async function passwordAccount(userId: string) {
  const [row] = await db()
    .select({ id: account.id, email: user.email })
    .from(account)
    .innerJoin(user, eq(user.id, account.userId))
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
  return row ?? null;
}

/** Sends the normal "reset your password" email. It's valid for an hour. */
async function mailResetLink(email: string) {
  const { auth } = await import("./auth");
  await auth().api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
}

/**
 * Emails the user a link to choose a new password. Their current password keeps working until
 * they use it, so this is the gentle option for "I forgot my password" tickets.
 */
export async function sendPasswordReset(
  actor: Actor,
  userId: string,
  note: string,
): Promise<Guard> {
  const guard = await guardTarget(actor.id, userId);
  if (!guard.ok) return guard;
  const acct = await passwordAccount(userId);
  if (!acct) return { ok: false, error: "This account has no password to reset." };
  await mailResetLink(acct.email);
  await log(actor.id, "admin.password_reset_link", "user", userId, { note });
  return { ok: true };
}

/**
 * For an account that looks taken over: the old password stops working, every device is signed
 * out, and a reset link goes to the account's email. Only the owner of that inbox gets back in.
 */
export async function forcePasswordReset(
  actor: Actor,
  userId: string,
  note: string,
): Promise<Guard> {
  if (!isAdmin(actor.role)) return { ok: false, error: "Only an admin can do this." };
  const guard = await guardTarget(actor.id, userId);
  if (!guard.ok) return guard;
  const acct = await passwordAccount(userId);
  if (!acct) return { ok: false, error: "This account has no password to reset." };
  // A hash of a random secret nobody is told: a valid hash, so sign-in fails normally.
  const unusable = await hashPassword(generateRandomString(48));
  await run([
    db()
      .update(account)
      .set({ password: unusable, updatedAt: new Date() })
      .where(eq(account.id, acct.id)),
    db().delete(session).where(eq(session.userId, userId)),
    log(actor.id, "admin.password_force_reset", "user", userId, { note }),
  ]);
  await disconnect(userId);
  await mailResetLink(acct.email);
  return { ok: true };
}

/** For someone who lost their authenticator and backup codes, once they've proved who they are. */
export async function disableTwoFactor(actor: Actor, userId: string, note: string): Promise<Guard> {
  if (!isAdmin(actor.role)) return { ok: false, error: "Only an admin can do this." };
  const guard = await guardTarget(actor.id, userId);
  if (!guard.ok) return guard;
  const [u] = await db()
    .select({ on: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId));
  if (!u?.on) return { ok: false, error: "Two-step login is already off." };
  await run([
    db().delete(twoFactor).where(eq(twoFactor.userId, userId)),
    db().update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId)),
    db().delete(session).where(eq(session.userId, userId)),
    log(actor.id, "admin.two_factor_disable", "user", userId, { note }),
  ]);
  await disconnect(userId);
  return { ok: true };
}

export async function verifyEmail(adminId: string, userId: string) {
  await run([
    db().update(user).set({ emailVerified: true }).where(eq(user.id, userId)),
    log(adminId, "admin.verify_email", "user", userId),
  ]);
}

/** Gives Refract Prism without a subscription (or takes the gift back). Subscriptions are untouched. */
export async function setPlusGift(adminId: string, userId: string, gift: boolean, why: string) {
  const { setGift } = await import("./billing");
  const plan = await setGift(userId, gift);
  await log(adminId, gift ? "admin.plus_gift" : "admin.plus_ungift", "user", userId, {
    reason: why,
    plan,
  });
}

/** Roles the console can give. The owner role is only ever set in the database. */
export const ASSIGNABLE_ROLES = ["admin", "moderator", "support", "user"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

const RANK: Record<Role, number> = { support: 1, moderator: 2, admin: 3, owner: 4 };
const rank = (role: string | null | undefined) => {
  const r = asRole(role);
  return r ? RANK[r] : 0;
};

/**
 * Admins can make people moderators or take that away; only the owner can give or remove the
 * admin role. Nobody changes their own role or the owner's.
 */
export async function setRole(actor: Actor, userId: string, role: AssignableRole): Promise<Guard> {
  if (!isAdmin(actor.role)) return { ok: false, error: "Only admins can change roles." };
  if (actor.id === userId) return { ok: false, error: "You can't change your own role." };
  const current = await roleOf(userId);
  if (isOwner(current)) return { ok: false, error: "The owner's role can't be changed here." };
  if ((role === "admin" || current === "admin") && !isOwner(actor.role))
    return { ok: false, error: "Only the owner can give or take away the admin role." };
  const next = role === "user" ? null : role;
  await run([
    db().update(user).set({ role: next }).where(eq(user.id, userId)),
    // Someone who loses powers signs in again, so nothing from the old role lingers in a session.
    ...(rank(next) < rank(current) ? [db().delete(session).where(eq(session.userId, userId))] : []),
    log(actor.id, "admin.set_role", "user", userId, { role, from: current ?? "user" }),
  ]);
  return { ok: true };
}

export async function addNote(adminId: string, userId: string, note: string) {
  await log(adminId, "admin.note", "user", userId, { note });
}

/** Permanently deletes an account and everything in it, including uploaded media. */
export async function deleteUser(adminId: string, userId: string, reason: string): Promise<Guard> {
  const g = await guardTarget(adminId, userId);
  if (!g.ok) return g;
  const [u] = await db()
    .select({ email: user.email, username: user.username })
    .from(user)
    .where(eq(user.id, userId));
  const { revokeAll } = await import("./billing");
  await revokeAll(userId);
  const keys = await mediaKeysOf(userId);
  await Promise.all(keys.map(deleteMedia));
  const { deleteApplicationFiles } = await import("./applications");
  await deleteApplicationFiles(userId);
  await deleteShareImages(userId).catch(() => undefined);
  const { deleteFirebaseMirror } = await import("./firebase-mailer");
  await deleteFirebaseMirror(u.email).catch(() => undefined);
  const { releaseReports } = await import("./moderation");
  await releaseReports(userId);
  // The audit row keeps the username for the record, never the email address.
  await run([
    log(adminId, "admin.delete_user", "user", userId, { username: u.username, reason }),
    db().delete(user).where(eq(user.id, userId)),
  ]);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Pages

export const PAGE_FILTERS = ["all", "published", "drafts", "suspended", "popular"] as const;
export type PageFilter = (typeof PAGE_FILTERS)[number];

export async function listPages({
  q,
  filter,
  page,
}: {
  q: string;
  filter: PageFilter;
  page: number;
}) {
  const where = and(
    q
      ? or(
          ilike(profile.slug, like(q)),
          ilike(profile.displayName, like(q)),
          ilike(profile.bio, like(q)),
        )
      : undefined,
    filter === "published"
      ? and(eq(profile.published, true), isNull(profile.suspendedAt))
      : undefined,
    filter === "drafts" ? eq(profile.published, false) : undefined,
    filter === "suspended" ? isNotNull(profile.suspendedAt) : undefined,
  );
  const [rows, [{ total }]] = await db().batch([
    db()
      .select({
        id: profile.id,
        slug: profile.slug,
        displayName: profile.displayName,
        bio: profile.bio,
        published: profile.published,
        suspendedAt: profile.suspendedAt,
        views: profile.viewCount,
        badges: profile.badges,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
        ownerId: user.id,
        ownerBanned: user.banned,
        blocks: sql<number>`(select count(*) from ${block} where ${block.profileId} = ${profile.id})::int`,
      })
      .from(profile)
      .innerJoin(user, eq(user.id, profile.userId))
      .where(where)
      .orderBy(filter === "popular" ? desc(profile.viewCount) : desc(profile.updatedAt))
      .limit(PAGE_SIZE)
      .offset(page * PAGE_SIZE),
    db().select({ total: count() }).from(profile).where(where),
  ]);
  return { rows: rows.map((r) => ({ ...r, badges: readBadges(r.badges) })), total };
}

/** Hides a page. Staff can't hide their own page or the owner's. */
export async function suspendPage(
  adminId: string,
  profileId: string,
  statement: string,
): Promise<Guard> {
  const [p] = await db()
    .select({ userId: profile.userId, role: user.role })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(eq(profile.id, profileId));
  if (!p) return { ok: false, error: "Page not found." };
  if (p.userId === adminId) return { ok: false, error: "You can't hide your own page." };
  if (isOwner(p.role)) return { ok: false, error: "This is the owner's page." };
  await run([
    db().update(profile).set({ suspendedAt: new Date() }).where(eq(profile.id, profileId)),
    staffDecision(adminId, { profileId, statement }),
    log(adminId, "admin.suspend_page", "profile", profileId, { reason: statement }),
  ]);
  await tellOnDiscord(p.userId, {
    title: "Page hidden",
    body: "Refract staff hid one of your pages, so visitors can't see it.",
    reason: statement,
    tone: "bad",
    button: { label: "Open your dashboard", path: "/dashboard" },
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Links

export const LINK_FILTERS = ["flagged", "unchecked", "all"] as const;
export type LinkFilter = (typeof LINK_FILTERS)[number];

export async function listLinks({
  q,
  filter,
  page,
}: {
  q: string;
  filter: LinkFilter;
  page: number;
}) {
  const where = and(
    isNotNull(block.url),
    q ? or(ilike(block.url, like(q)), ilike(block.title, like(q))) : undefined,
    filter === "flagged" ? eq(block.safety, "flagged") : undefined,
    filter === "unchecked" ? eq(block.safety, "unchecked") : undefined,
  );
  const [rows, [{ total }]] = await db().batch([
    db()
      .select({
        id: block.id,
        type: block.type,
        title: block.title,
        url: block.url,
        safety: block.safety,
        checkedAt: block.safetyCheckedAt,
        visible: block.visible,
        updatedAt: block.updatedAt,
        profileId: profile.id,
        slug: profile.slug,
        ownerId: profile.userId,
        clicks: sql<number>`(select count(*) from event e where e.block_id = ${block.id} and e.type = 'click')::int`,
      })
      .from(block)
      .innerJoin(profile, eq(profile.id, block.profileId))
      .where(where)
      .orderBy(desc(block.updatedAt))
      .limit(PAGE_SIZE)
      .offset(page * PAGE_SIZE),
    db().select({ total: count() }).from(block).where(where),
  ]);
  return { rows, total };
}

export async function setLinkSafety(
  adminId: string,
  blockId: string,
  safety: "flagged" | "safe",
  statement: string,
) {
  const [b] = await db()
    .select({ profileId: block.profileId, url: block.url, userId: profile.userId })
    .from(block)
    .innerJoin(profile, eq(profile.id, block.profileId))
    .where(eq(block.id, blockId));
  if (!b) return false;
  await run([
    db().update(block).set({ safety, safetyCheckedAt: new Date() }).where(eq(block.id, blockId)),
    ...(safety === "flagged"
      ? [staffDecision(adminId, { profileId: b.profileId, blockId, statement })]
      : []),
    log(adminId, safety === "flagged" ? "admin.flag_link" : "admin.clear_link", "block", blockId, {
      reason: statement,
      profileId: b.profileId,
      // The scanner leaves an address alone once staff have cleared it.
      url: b.url,
    }),
  ]);
  if (safety === "flagged")
    await tellOnDiscord(b.userId, {
      title: "Link disabled",
      body: "Refract staff disabled a link on your page. The rest of your page works as normal.",
      reason: statement,
      tone: "warn",
      button: { label: "Open your dashboard", path: "/dashboard" },
    });
  return true;
}

// ---------------------------------------------------------------------------------------------
// Media

/** Recent uploads that haven't been deleted, newest first. */
export async function listMedia(page: number) {
  const deleted = sql`not exists (select 1 from ${auditLog} d where d.action in ('media.delete', 'admin.media.delete') and d.target_id = ${auditLog.targetId})`;
  const where = and(inArray(auditLog.action, ["media.upload", "avatar.upload"]), deleted);
  const [rows, [{ total }]] = await db().batch([
    db()
      .select({
        key: auditLog.targetId,
        action: auditLog.action,
        bytes: sql<number | null>`(${auditLog.metadata}->>'bytes')::int`,
        createdAt: auditLog.createdAt,
        userId: auditLog.actorId,
        username: user.username,
      })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(PAGE_SIZE)
      .offset(page * PAGE_SIZE),
    db().select({ total: count() }).from(auditLog).where(where),
  ]);
  return { rows: rows.filter((r): r is typeof r & { key: string } => !!r.key), total };
}

/** Removes a file and anything on the owner's profile that points at it. */
export async function removeMedia(adminId: string, key: string, reason: string) {
  const [up] = await db()
    .select({ userId: auditLog.actorId })
    .from(auditLog)
    .where(
      and(inArray(auditLog.action, ["media.upload", "avatar.upload"]), eq(auditLog.targetId, key)),
    )
    .limit(1);
  await deleteMedia(key);
  const ops: BatchItem<"pg">[] = [
    log(adminId, "admin.media.delete", "media", key, { reason, owner: up?.userId }),
  ];
  if (up?.userId) {
    ops.push(
      db()
        .update(profile)
        .set({ avatarKey: null })
        .where(and(eq(profile.userId, up.userId), eq(profile.avatarKey, key))),
    );
    // Theme references (backgrounds, banner, music) fall back to defaults when the file is gone:
    // the profile renders without it, and the owner sees the file is missing in the editor.
    const pages = await db()
      .select({ id: profile.id })
      .from(profile)
      .where(eq(profile.userId, up.userId));
    for (const p of pages) {
      ops.push(
        staffDecision(adminId, { profileId: p.id, statement: reason, details: MEDIA_REMOVED }),
      );
    }
  }
  await run(ops);
  if (up?.userId)
    await tellOnDiscord(up.userId, {
      title: "Upload removed",
      body: "Refract staff removed a file you uploaded.",
      reason,
      tone: "warn",
      button: { label: "Open your dashboard", path: "/dashboard" },
    });
}

// ---------------------------------------------------------------------------------------------
// Audit log

export async function listAudit({
  action,
  actor,
  page,
}: {
  action: string;
  actor: string;
  page: number;
}) {
  const where = and(
    action ? ilike(auditLog.action, `${action.replace(/[\\%_]/g, "")}%`) : undefined,
    actor ? or(ilike(user.username, like(actor)), eq(auditLog.actorId, actor)) : undefined,
  );
  const [rows, [{ total }]] = await db().batch([
    db()
      .select({
        id: auditLog.id,
        action: auditLog.action,
        actorId: auditLog.actorId,
        actor: user.username,
        actorRole: user.role,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        metadata: auditLog.metadata,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(PAGE_SIZE)
      .offset(page * PAGE_SIZE),
    db()
      .select({ total: count() })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(where),
  ]);
  return { rows, total };
}

export async function openReportCount(opts: { contactOnly?: boolean } = {}) {
  const [{ n }] = await db()
    .select({ n: count() })
    .from(report)
    .where(
      and(
        eq(report.status, "open"),
        opts.contactOnly ? and(isNull(report.profileId), isNull(report.messageId)) : undefined,
      ),
    );
  return n;
}
