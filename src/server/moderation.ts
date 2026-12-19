import "server-only";
import type { BatchItem } from "drizzle-orm/batch";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { alias } from "drizzle-orm/pg-core";
import { auditLog, block, message, profile, report, user } from "@/db/schema";
import { visitorHash } from "@/lib/analytics";
import type { ModerationAction, ReportReason } from "@/lib/validation/report";
import { isFix, type AccountAction } from "@/lib/moderation";
import type { ModEvidence } from "@/db/schema";
import { EnforcementError, issueAction } from "./enforcement";
import { applyFix } from "./fixes";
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
/** The account an auto-mod report or upload report is about. */
const subjectUser = alias(user, "subject_user");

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

export type QueueView = "open" | "escalated" | "mine" | "auto" | "handled";

/**
 * The report queue. `contactOnly`: just the contact form (what support staff see). Open reports
 * are sorted by priority, then oldest first; handled ones newest first.
 */
export async function listReports(
  view: QueueView,
  opts: { contactOnly?: boolean; me?: string } = {},
) {
  const subject = alias(user, "subject");
  const claimer = alias(user, "claimer");
  const handler = alias(user, "handler");
  const open = view !== "handled";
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
      handledBy: handler.username,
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
      messageRemoved: isNotNull(message.deletedAt),
      evidence: report.evidence,
      senderId: message.senderId,
      senderUsername: sender.username,
      senderBanned: sender.banned,
      source: report.source,
      autoRule: report.autoRule,
      priority: report.priority,
      subjectUserId: report.subjectUserId,
      subjectUsername: subject.username,
      mediaKey: report.mediaKey,
      claimedBy: report.claimedBy,
      claimedByName: claimer.username,
      claimedAt: report.claimedAt,
      escalated: report.escalated,
      notes: report.notes,
    })
    .from(report)
    .leftJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(user, eq(user.id, profile.userId))
    .leftJoin(block, eq(block.id, report.blockId))
    .leftJoin(message, eq(message.id, report.messageId))
    .leftJoin(sender, eq(sender.id, message.senderId))
    .leftJoin(subject, eq(subject.id, report.subjectUserId))
    .leftJoin(claimer, eq(claimer.id, report.claimedBy))
    .leftJoin(handler, eq(handler.id, report.handledBy))
    .where(
      and(
        open ? eq(report.status, "open") : inArray(report.status, ["actioned", "dismissed"]),
        opts.contactOnly
          ? and(
              isNull(report.profileId),
              isNull(report.messageId),
              isNull(report.subjectUserId),
              eq(report.source, "user"),
            )
          : undefined,
        view === "escalated" ? eq(report.escalated, true) : undefined,
        view === "mine" && opts.me ? eq(report.claimedBy, opts.me) : undefined,
        view === "auto" ? eq(report.source, "auto") : undefined,
      ),
    )
    .orderBy(...(open ? [desc(report.priority), report.createdAt] : [desc(report.handledAt)]))
    .limit(100);
}

/** Counts for the queue tabs. */
export async function queueCounts(opts: { contactOnly?: boolean; me?: string } = {}) {
  const [row] = await db()
    .select({
      open: sql<number>`count(*)::int`,
      escalated: sql<number>`count(*) filter (where ${report.escalated})::int`,
      mine: sql<number>`count(*) filter (where ${report.claimedBy} = ${opts.me ?? ""})::int`,
      auto: sql<number>`count(*) filter (where ${report.source} = 'auto')::int`,
      urgent: sql<number>`count(*) filter (where ${report.priority} >= 2)::int`,
    })
    .from(report)
    .where(
      and(
        eq(report.status, "open"),
        opts.contactOnly
          ? and(
              isNull(report.profileId),
              isNull(report.messageId),
              isNull(report.subjectUserId),
              eq(report.source, "user"),
            )
          : undefined,
      ),
    );
  return row!;
}

export type DecideResult = { ok: true } | { ok: false; error: string };

/**
 * Applies a decision: what happens to the content (`action`) and to the account (`account`).
 * Anything but a dismissal is recorded as an account action the person sees, so they always learn
 * what was decided and can appeal it. The caller must already have checked the actor's role.
 */
export async function decide(
  adminId: string,
  input: {
    reportId: string;
    action: ModerationAction;
    decision: string;
    account?: AccountAction;
    rule?: ReportReason;
  },
  /** `owner`: the owner decides anything, including reports about their own content. */
  opts: { supportOnly?: boolean; owner?: boolean; source?: "staff" | "auto" } = {},
): Promise<DecideResult> {
  const source = opts.source ?? "staff";
  const account = input.account ?? "none";
  const [r] = await db()
    .select({
      id: report.id,
      status: report.status,
      reason: report.reason,
      profileId: report.profileId,
      slug: profile.slug,
      blockId: report.blockId,
      blockTitle: block.title,
      blockUrl: block.url,
      messageId: report.messageId,
      evidence: report.evidence,
      source: report.source,
      subjectUserId: report.subjectUserId,
      subjectRole: subjectUser.role,
      pageOwnerId: profile.userId,
      pageOwnerRole: user.role,
      senderId: message.senderId,
      senderRole: sender.role,
    })
    .from(report)
    .leftJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(user, eq(user.id, profile.userId))
    .leftJoin(block, eq(block.id, report.blockId))
    .leftJoin(message, eq(message.id, report.messageId))
    .leftJoin(sender, eq(sender.id, message.senderId))
    .leftJoin(subjectUser, eq(subjectUser.id, report.subjectUserId))
    .where(eq(report.id, input.reportId))
    .limit(1);
  if (!r) return { ok: false, error: "Report not found" };
  if (r.status !== "open") return { ok: false, error: "This report was already handled" };
  const isContact = !r.profileId && !r.messageId && !r.subjectUserId && r.source === "user";
  if (opts.supportOnly && (!isContact || input.action !== "dismiss" || account !== "none"))
    return { ok: false, error: "Support can only close contact messages." };
  if (input.action === "dismiss" && account !== "none")
    return {
      ok: false,
      error: "Dismissing means nothing broke the rules, so there's no account action.",
    };
  if (input.action === "keep" && account === "none")
    return { ok: false, error: "Choose an account action, or dismiss the report." };
  // A reported chat message is about its sender's account, whether or not they have a page.
  const ownerId = r.senderId ?? r.pageOwnerId ?? r.subjectUserId;
  const ownerRole = r.senderId ? r.senderRole : r.pageOwnerId ? r.pageOwnerRole : r.subjectRole;
  const acting = input.action !== "dismiss" || account !== "none";
  if (acting && !ownerId)
    return { ok: false, error: "This message isn't about anyone, so it can only be dismissed" };
  if ((input.action === "suspend_page" || input.action === "disable_link") && !r.profileId)
    return { ok: false, error: "This report isn't about a page" };
  if (input.action === "remove_message" && !r.messageId)
    return { ok: false, error: "This report isn't about a message" };
  if (acting && ownerId === adminId && !opts.owner)
    return { ok: false, error: "This is about you. Another member of staff has to decide." };
  if (acting && ownerRole === "owner" && !opts.owner)
    return { ok: false, error: "This is about the owner. It can only be dismissed here." };
  // The owner's account is never actioned; content on it can still be taken down.
  if (ownerRole === "owner" && account !== "none")
    return { ok: false, error: "The owner's account can't be actioned. Choose no account action." };
  if (input.action === "disable_link" && !r.blockId)
    return { ok: false, error: "This report doesn't name a link" };
  // A profile fix is its own record (a notice they read); it goes first so a fix that can't be
  // made (no avatar, say) leaves the report open.
  const fixing = isFix(input.action) ? input.action : null;
  if (fixing) {
    try {
      const done = await applyFix({
        userId: ownerId!,
        action: fixing,
        rule: input.rule,
        reason: input.decision,
        source,
        createdBy: adminId,
        reportId: r.id,
        profileId: r.profileId,
      });
      if (!done) return { ok: false, error: "There was nothing to change." };
    } catch (e) {
      if (e instanceof EnforcementError) return { ok: false, error: e.message };
      throw e;
    }
  }

  const now = new Date();
  const ops: BatchItem<"pg">[] = [
    db()
      .update(report)
      .set({
        status: acting ? "actioned" : "dismissed",
        decision: input.decision,
        handledBy: adminId,
        handledAt: now,
      })
      .where(and(eq(report.id, r.id), eq(report.status, "open"))),
    db()
      .insert(auditLog)
      .values({
        actorId: adminId,
        action: `moderation.${input.action}`,
        targetType: "report",
        targetId: r.id,
        metadata: { profileId: r.profileId, blockId: r.blockId, messageId: r.messageId, account },
      }),
  ];
  if (input.action === "disable_link")
    ops.push(
      db()
        .update(block)
        .set({ safety: "flagged", safetyCheckedAt: now })
        .where(eq(block.id, r.blockId!)),
    );
  if (input.action === "suspend_page")
    ops.push(db().update(profile).set({ suspendedAt: now }).where(eq(profile.id, r.profileId!)));
  // The text is wiped like an unsend; the copy in the report stays as evidence.
  if (input.action === "remove_message")
    ops.push(
      db().update(message).set({ body: "", deletedAt: now }).where(eq(message.id, r.messageId!)),
    );
  await db().batch(ops as [BatchItem<"pg">, ...BatchItem<"pg">[]]);

  // With a fix, a separate record is only needed for a warning or ban.
  if (acting && ownerId && !(fixing && account === "none")) {
    const evidence: ModEvidence[] = [];
    if (r.messageId && r.evidence) evidence.push({ label: "Your message", text: r.evidence });
    else if (r.evidence) evidence.push({ label: "What was found", text: r.evidence });
    if (r.blockId)
      evidence.push({
        label: "Link",
        text: r.blockTitle ?? undefined,
        url: r.blockUrl ?? undefined,
      });
    if (r.slug) evidence.push({ label: "Page", text: `/${r.slug}` });
    await issueAction({
      userId: ownerId,
      action: account === "none" ? "note" : account,
      rule: input.rule ?? r.reason,
      reason: input.decision,
      evidence,
      content: {
        profileId: r.profileId ?? undefined,
        blockId: r.blockId ?? undefined,
        messageId: r.messageId ?? undefined,
        pageSuspended: input.action === "suspend_page" || undefined,
        linkDisabled: input.action === "disable_link" || undefined,
      },
      source,
      createdBy: adminId,
      reportId: r.id,
    });
  }
  return { ok: true };
}

/** Takes a report so others see someone is on it. Taking it from someone else is allowed. */
export async function claim(staffId: string, reportId: string, take: boolean) {
  await db()
    .update(report)
    .set(
      take ? { claimedBy: staffId, claimedAt: new Date() } : { claimedBy: null, claimedAt: null },
    )
    .where(and(eq(report.id, reportId), eq(report.status, "open")));
}

/** Sends a report up to admins (or back down), with a note saying why. */
export async function escalate(staffId: string, reportId: string, up: boolean, note: string) {
  await addNote(staffId, reportId, `${up ? "Escalated to admins" : "De-escalated"}: ${note}`);
  await db()
    .update(report)
    .set({ escalated: up, priority: up ? sql`greatest(${report.priority}, 1)` : report.priority })
    .where(eq(report.id, reportId));
}

/** An internal note on a report, signed with the author's username. */
export async function addNote(staffId: string, reportId: string, body: string) {
  const [u] = await db().select({ username: user.username }).from(user).where(eq(user.id, staffId));
  const entry = { by: u?.username ?? "staff", at: new Date().toISOString(), body };
  await db()
    .update(report)
    .set({ notes: sql`${report.notes} || ${JSON.stringify([entry])}::jsonb` })
    .where(eq(report.id, reportId));
}

/**
 * Run before deleting an account. A report can point at the person twice (their page, and them as
 * the subject or claimer); Postgres then trips over its own two "set null" cascades. Clearing the
 * user columns first leaves only the page one. Reports themselves are kept (DSA record keeping).
 */
export async function releaseReports(userId: string) {
  await db().update(report).set({ subjectUserId: null }).where(eq(report.subjectUserId, userId));
  await db().update(report).set({ claimedBy: null }).where(eq(report.claimedBy, userId));
  await db().update(report).set({ handledBy: null }).where(eq(report.handledBy, userId));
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
