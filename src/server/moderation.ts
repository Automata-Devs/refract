import "server-only";
import type { BatchItem } from "drizzle-orm/batch";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { alias } from "drizzle-orm/pg-core";
import { auditLog, block, message, profile, report, session, user } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import type { ModerationAction, ReportReason } from "@/lib/validation/report";
import { dailySalt } from "./analytics";
import { kv } from "./kv";

/*
 * DSA notice-and-action. Anyone can file a report (art. 16); an admin decides and writes a
 * statement of reasons (art. 17) that the page owner sees in their dashboard. Every decision is
 * recorded in the audit log.
 */

const REPORTS_PER_DAY = 5;

/** The account behind a reported message, which may have no page at all. */
const sender = alias(user, "sender");

/** Per-IP daily cap on reports, counted in KV under a salted hash (no raw IP is stored). */
export async function reportAllowed(ip: string) {
  const store = await kv("CACHE");
  const key = `reports:${await visitorHash([await dailySalt(), ip])}`;
  const used = Number((await store.get(key, "text")) ?? 0);
  if (used >= REPORTS_PER_DAY) return false;
  await store.put(key, String(used + 1), { expirationTtl: 86_400 });
  return true;
}

export async function createReport(input: {
  reason: ReportReason;
  profile: string;
  link: string;
  details: string;
  email: string;
}) {
  let profileId: string | null = null;
  let blockId: string | null = null;
  if (input.profile) {
    const [p] = await db()
      .select({ id: profile.id })
      .from(profile)
      .where(sql`lower(${profile.slug}) = ${input.profile.toLowerCase()}`)
      .limit(1);
    profileId = p?.id ?? null;
  }
  if (profileId && input.link) {
    const [b] = await db()
      .select({ id: block.id })
      .from(block)
      .where(and(eq(block.id, input.link), eq(block.profileId, profileId)))
      .limit(1);
    blockId = b?.id ?? null;
  }
  const [row] = await db()
    .insert(report)
    .values({
      profileId,
      blockId,
      reason: input.reason,
      details: input.details,
      reporterEmail: input.email || null,
    })
    .returning({ id: report.id });
  return row.id;
}

/** `contactOnly`: just the messages sent through the contact form (what support staff see). */
export async function listReports(
  status: "open" | "handled",
  opts: { contactOnly?: boolean } = {},
) {
  return db()
    .select({
      id: report.id,
      reason: report.reason,
      details: report.details,
      reporterEmail: report.reporterEmail,
      status: report.status,
      decision: report.decision,
      createdAt: report.createdAt,
      handledAt: report.handledAt,
      profileId: report.profileId,
      slug: profile.slug,
      suspended: isNotNull(profile.suspendedAt),
      ownerBanned: user.banned,
      ownerId: user.id,
      blockId: report.blockId,
      blockTitle: block.title,
      blockUrl: block.url,
      blockSafety: block.safety,
      messageId: report.messageId,
      evidence: report.evidence,
      senderId: message.senderId,
      senderUsername: sender.username,
      senderBanned: sender.banned,
    })
    .from(report)
    .leftJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(user, eq(user.id, profile.userId))
    .leftJoin(block, eq(block.id, report.blockId))
    .leftJoin(message, eq(message.id, report.messageId))
    .leftJoin(sender, eq(sender.id, message.senderId))
    .where(
      and(
        status === "open"
          ? eq(report.status, "open")
          : inArray(report.status, ["actioned", "dismissed"]),
        opts.contactOnly ? and(isNull(report.profileId), isNull(report.messageId)) : undefined,
      ),
    )
    .orderBy(status === "open" ? report.createdAt : desc(report.handledAt))
    .limit(100);
}

export type DecideResult = { ok: true } | { ok: false; error: string };

/** Applies an admin's decision. The caller must already have checked that `adminId` is an admin. */
export async function decide(
  adminId: string,
  input: { reportId: string; action: ModerationAction; decision: string },
  opts: { supportOnly?: boolean } = {},
): Promise<DecideResult> {
  const [r] = await db()
    .select({
      id: report.id,
      status: report.status,
      profileId: report.profileId,
      blockId: report.blockId,
      messageId: report.messageId,
      pageOwnerId: profile.userId,
      pageOwnerRole: user.role,
      senderId: message.senderId,
      senderRole: sender.role,
    })
    .from(report)
    .leftJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(user, eq(user.id, profile.userId))
    .leftJoin(message, eq(message.id, report.messageId))
    .leftJoin(sender, eq(sender.id, message.senderId))
    .where(eq(report.id, input.reportId))
    .limit(1);
  if (!r) return { ok: false, error: "Report not found" };
  if (r.status !== "open") return { ok: false, error: "This report was already handled" };
  if (opts.supportOnly && (r.profileId || r.messageId || input.action !== "dismiss"))
    return { ok: false, error: "Support can only close contact messages." };
  // A reported chat message is about its sender's account, whether or not they have a page.
  const ownerId = r.senderId ?? r.pageOwnerId;
  const ownerRole = r.senderId ? r.senderRole : r.pageOwnerRole;
  if (input.action !== "dismiss" && !r.profileId && !r.senderId) {
    return { ok: false, error: "This message isn't about a page, so it can only be dismissed" };
  }
  if ((input.action === "suspend_page" || input.action === "disable_link") && !r.profileId) {
    return { ok: false, error: "This report isn't about a page" };
  }
  if (input.action !== "dismiss" && ownerId === adminId) {
    return { ok: false, error: "This is your own page. Another member of staff has to decide." };
  }
  if (input.action !== "dismiss" && ownerRole === "owner") {
    return { ok: false, error: "This is the owner's page. It can only be dismissed here." };
  }
  if (input.action === "disable_link" && !r.blockId) {
    return { ok: false, error: "This report doesn't name a link" };
  }

  const now = new Date();
  const ops: BatchItem<"pg">[] = [
    db()
      .update(report)
      .set({
        status: input.action === "dismiss" ? "dismissed" : "actioned",
        decision: input.decision,
        handledBy: adminId,
        handledAt: now,
      })
      .where(eq(report.id, r.id)),
    db()
      .insert(auditLog)
      .values({
        actorId: adminId,
        action: `moderation.${input.action}`,
        targetType: "report",
        targetId: r.id,
        metadata: { profileId: r.profileId, blockId: r.blockId, messageId: r.messageId },
      }),
  ];
  if (input.action === "disable_link") {
    ops.push(
      db()
        .update(block)
        .set({ safety: "flagged", safetyCheckedAt: now })
        .where(eq(block.id, r.blockId!)),
    );
  }
  if ((input.action === "suspend_page" || input.action === "ban_account") && r.profileId) {
    ops.push(db().update(profile).set({ suspendedAt: now }).where(eq(profile.id, r.profileId)));
  }
  if (input.action === "ban_account" && ownerId) {
    ops.push(
      db()
        .update(user)
        .set({ banned: true, banReason: input.decision })
        .where(eq(user.id, ownerId)),
      db().delete(session).where(eq(session.userId, ownerId)),
    );
  }
  await db().batch(ops as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  return { ok: true };
}

/** Undoes a page suspension (after an appeal, for example). Recorded in the audit log. */
export async function restorePage(adminId: string, profileId: string, reason: string) {
  await db().batch([
    db().update(profile).set({ suspendedAt: null }).where(eq(profile.id, profileId)),
    db().insert(auditLog).values({
      actorId: adminId,
      action: "moderation.restore_page",
      targetType: "profile",
      targetId: profileId,
      metadata: { reason },
    }),
  ]);
}

/** What the owner must be told (DSA art. 17): actions in force on their page and the reasons. */
export async function moderationNotices(userId: string) {
  return db()
    .select({
      id: report.id,
      decision: report.decision,
      handledAt: report.handledAt,
      blockTitle: block.title,
      pageSuspended: isNotNull(profile.suspendedAt),
      linkDisabled: sql<boolean>`coalesce(${block.safety} = 'flagged', false)`,
      mediaRemoved: sql<boolean>`${report.details} = 'Refract staff removed an uploaded file.'`,
    })
    .from(report)
    .innerJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(block, eq(block.id, report.blockId))
    .where(
      and(
        eq(profile.userId, userId),
        eq(report.status, "actioned"),
        // Removed uploads are one-off actions, so they're shown for 30 days.
        sql`(${profile.suspendedAt} is not null or ${block.safety} = 'flagged'
          or (${report.details} = 'Refract staff removed an uploaded file.'
              and ${report.handledAt} > now() - interval '30 days'))`,
      ),
    )
    .orderBy(desc(report.handledAt))
    .limit(10);
}
