import "server-only";
import { and, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { appeal, auditLog, modAction, user } from "@/db/schema";
import { APPEAL_DAYS, actionTitle, type AccountAction } from "@/lib/moderation";
import { isAdmin, isModerator, isOwner } from "@/lib/roles";
import { EnforcementError, notifyOutcome, reduce, reverse } from "./enforcement";

/*
 * Appeals and reviews: the two ways a decision gets a second look.
 *   - An appeal comes from the person, once per action, within {APPEAL_DAYS} days, through its own
 *     form (not the report form). Someone other than whoever took the action decides it.
 *   - A review is the team checking its own work: every action, auto-mod's first, can be
 *     confirmed or overturned by another member of staff.
 */

export { APPEAL_DAYS };

type Actor = { id: string; role?: string | null };
const creator = alias(user, "creator");
const decider = alias(user, "decider");
const subject = alias(user, "subject");

// ---------------------------------------------------------------------------------------------
// Appeals (the person)

export async function appealable(userId: string, actionId: string) {
  const [r] = await db()
    .select({ action: modAction, appealId: appeal.id })
    .from(modAction)
    .leftJoin(appeal, eq(appeal.actionId, modAction.id))
    .where(and(eq(modAction.id, actionId), eq(modAction.userId, userId)));
  if (!r) return { ok: false as const, reason: "That decision doesn't exist." };
  if (r.appealId) return { ok: false as const, reason: "You've already appealed this decision." };
  if (r.action.reversedAt)
    return { ok: false as const, reason: "This decision was already reversed." };
  if (Date.now() - r.action.createdAt.getTime() > APPEAL_DAYS * 86_400_000)
    return {
      ok: false as const,
      reason: `Appeals are open for ${APPEAL_DAYS} days after a decision, and this one is older.`,
    };
  return { ok: true as const, action: r.action, title: actionTitle(r.action) };
}

export async function submitAppeal(userId: string, actionId: string, body: string) {
  const check = await appealable(userId, actionId);
  if (!check.ok) throw new EnforcementError(check.reason);
  const [row] = await db()
    .insert(appeal)
    .values({ actionId, userId, body })
    .onConflictDoNothing()
    .returning({ id: appeal.id });
  if (!row) throw new EnforcementError("You've already appealed this decision.");
  await db().insert(auditLog).values({
    actorId: userId,
    action: "appeal.submit",
    targetType: "mod_action",
    targetId: actionId,
  });
  return row.id;
}

// ---------------------------------------------------------------------------------------------
// Appeals (staff)

export async function listAppeals(status: "pending" | "decided") {
  return db()
    .select({
      id: appeal.id,
      body: appeal.body,
      status: appeal.status,
      decision: appeal.decision,
      decidedAt: appeal.decidedAt,
      createdAt: appeal.createdAt,
      decider: decider.username,
      userId: appeal.userId,
      username: subject.username,
      action: modAction,
      actionBy: creator.username,
    })
    .from(appeal)
    .innerJoin(modAction, eq(modAction.id, appeal.actionId))
    .leftJoin(subject, eq(subject.id, appeal.userId))
    .leftJoin(creator, eq(creator.id, modAction.createdBy))
    .leftJoin(decider, eq(decider.id, appeal.decidedBy))
    .where(status === "pending" ? eq(appeal.status, "pending") : ne(appeal.status, "pending"))
    .orderBy(status === "pending" ? appeal.createdAt : desc(appeal.decidedAt))
    .limit(100);
}

export async function pendingAppealCount() {
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(appeal)
    .where(eq(appeal.status, "pending"));
  return n;
}

export type AppealOutcome = "upheld" | "reduced" | "overturned";

export async function decideAppeal(
  actor: Actor,
  input: { id: string; outcome: AppealOutcome; reduceTo?: AccountAction; decision: string },
  /** `ai`: Refract's AI moderator, which also decides appeals on its own decisions. */
  opts: { ai?: boolean } = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isModerator(actor.role))
    return { ok: false, error: "Only moderators and admins decide appeals." };
  if (input.decision.trim().length < 20)
    return { ok: false, error: "Explain the outcome in at least 20 characters. They'll read it." };
  const [a] = await db()
    .select({ appeal, action: modAction })
    .from(appeal)
    .innerJoin(modAction, eq(modAction.id, appeal.actionId))
    .where(eq(appeal.id, input.id));
  if (!a) return { ok: false, error: "Appeal not found." };
  if (a.appeal.status !== "pending")
    return { ok: false, error: "This appeal was already decided." };
  if (a.appeal.userId === actor.id)
    return { ok: false, error: "You can't decide your own appeal." };
  // Someone else looks at an appeal, except the owner, who can decide anything.
  if (a.action.createdBy === actor.id && !isOwner(actor.role) && !opts.ai)
    return {
      ok: false,
      error: "You made the original decision. Someone else has to look at the appeal.",
    };
  // A permanent ban is only lifted or reduced by an admin.
  if (
    a.action.kind === "ban" &&
    !a.action.endsAt &&
    input.outcome !== "upheld" &&
    !isAdmin(actor.role)
  )
    return { ok: false, error: "Only an admin can change a permanent ban. Escalate it." };
  try {
    if (input.outcome === "overturned")
      await reverse(actor.id, a.action.id, `Appeal: ${input.decision}`);
    if (input.outcome === "reduced") {
      if (!input.reduceTo) return { ok: false, error: "Choose what to reduce it to." };
      await reduce(actor.id, a.action.id, input.reduceTo);
    }
  } catch (e) {
    if (e instanceof EnforcementError) return { ok: false, error: e.message };
    throw e;
  }
  const [done] = await db()
    .update(appeal)
    .set({
      status: input.outcome,
      decision: input.decision.trim(),
      decidedBy: actor.id,
      decidedAt: new Date(),
    })
    .where(and(eq(appeal.id, input.id), eq(appeal.status, "pending")))
    .returning({ id: appeal.id });
  if (!done) return { ok: false, error: "This appeal was already decided." };
  await db()
    .insert(auditLog)
    .values({
      actorId: actor.id,
      action: `appeal.${input.outcome}`,
      targetType: "appeal",
      targetId: input.id,
      metadata: { actionId: a.action.id, reduceTo: input.reduceTo ?? null },
    });
  const title =
    input.outcome === "overturned"
      ? "Your appeal was accepted"
      : input.outcome === "reduced"
        ? "Your appeal was partly accepted"
        : "Your appeal was reviewed";
  await notifyOutcome(
    a.appeal.userId,
    title,
    `${
      input.outcome === "overturned"
        ? "We reversed the decision. It no longer counts against your account."
        : input.outcome === "reduced"
          ? "We made the decision lighter."
          : "We looked again and the decision stays."
    }\n\n${opts.ai ? "From Refract's AI moderator" : "From the team"}: ${input.decision.trim()}`,
  );
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Reviews (the team checking decisions)

export type ReviewFilter = "auto" | "unreviewed" | "overturned" | "all";

export async function listDecisions(filter: ReviewFilter) {
  const reviewer = alias(user, "reviewer");
  return db()
    .select({
      action: modAction,
      username: subject.username,
      by: creator.username,
      reviewer: reviewer.username,
      appealStatus: appeal.status,
    })
    .from(modAction)
    .leftJoin(subject, eq(subject.id, modAction.userId))
    .leftJoin(creator, eq(creator.id, modAction.createdBy))
    .leftJoin(reviewer, eq(reviewer.id, modAction.reviewedBy))
    .leftJoin(appeal, eq(appeal.actionId, modAction.id))
    .where(
      filter === "auto"
        ? and(eq(modAction.source, "auto"), eq(modAction.reviewStatus, "unreviewed"))
        : filter === "unreviewed"
          ? eq(modAction.reviewStatus, "unreviewed")
          : filter === "overturned"
            ? eq(modAction.reviewStatus, "overturned")
            : undefined,
    )
    .orderBy(
      // Auto-mod's decisions first: nobody has looked at them yet.
      sql`case when ${modAction.source} = 'auto' and ${modAction.reviewStatus} = 'unreviewed' then 0 else 1 end`,
      desc(modAction.createdAt),
    )
    .limit(100);
}

export async function unreviewedCount() {
  const [row] = await db()
    .select({
      all: sql<number>`count(*)::int`,
      auto: sql<number>`count(*) filter (where ${modAction.source} = 'auto')::int`,
    })
    .from(modAction)
    .where(
      and(
        eq(modAction.reviewStatus, "unreviewed"),
        // Only the last 90 days: older decisions aren't worth a badge in the nav.
        gt(modAction.createdAt, new Date(Date.now() - 90 * 86_400_000)),
      ),
    );
  return row!;
}

export async function reviewDecision(
  actor: Actor,
  input: { id: string; verdict: "confirmed" | "overturned"; note: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isModerator(actor.role))
    return { ok: false, error: "Only moderators and admins review decisions." };
  const [r] = await db().select().from(modAction).where(eq(modAction.id, input.id));
  if (!r) return { ok: false, error: "Decision not found." };
  if (r.reviewStatus !== "unreviewed")
    return { ok: false, error: "This decision was already reviewed." };
  if (r.createdBy === actor.id && !isOwner(actor.role))
    return { ok: false, error: "Someone else has to review your own decision." };
  if (r.userId === actor.id) return { ok: false, error: "This decision is about you." };
  if (input.verdict === "overturned" && input.note.trim().length < 20)
    return { ok: false, error: "Say why it was wrong in at least 20 characters. They'll read it." };
  if (input.verdict === "overturned" && r.kind === "ban" && !r.endsAt && !isAdmin(actor.role))
    return { ok: false, error: "Only an admin can overturn a permanent ban." };
  const [done] = await db()
    .update(modAction)
    .set({
      reviewStatus: input.verdict,
      reviewedBy: actor.id,
      reviewedAt: new Date(),
      reviewNote: input.note.trim(),
    })
    .where(and(eq(modAction.id, r.id), eq(modAction.reviewStatus, "unreviewed")))
    .returning({ id: modAction.id });
  if (!done) return { ok: false, error: "This decision was already reviewed." };
  await db()
    .insert(auditLog)
    .values({
      actorId: actor.id,
      action: `review.${input.verdict}`,
      targetType: "mod_action",
      targetId: r.id,
    });
  if (input.verdict === "overturned" && !r.reversedAt) {
    await reverse(actor.id, r.id, `Review: ${input.note}`);
    await notifyOutcome(
      r.userId,
      "We reversed a decision on your account",
      `Another member of the team reviewed "${actionTitle(r)}" and found it was a mistake. It no longer counts against your account.\n\n${input.note.trim()}`,
    );
  }
  return { ok: true };
}

/** For the user's admin page: their actions, newest first. */
export async function actionsFor(userId: string) {
  return db()
    .select({ action: modAction, by: creator.username, appealStatus: appeal.status })
    .from(modAction)
    .leftJoin(creator, eq(creator.id, modAction.createdBy))
    .leftJoin(appeal, eq(appeal.actionId, modAction.id))
    .where(eq(modAction.userId, userId))
    .orderBy(desc(modAction.createdAt))
    .limit(50);
}

/** Pending items per member of staff for the team overview. */
export async function teamStats(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000);
  return db()
    .select({
      id: user.id,
      username: user.username,
      role: user.role,
      decisions: sql<number>`(select count(*) from ${auditLog} where ${auditLog.actorId} = "user"."id" and ${auditLog.action} like 'moderation.%' and ${auditLog.createdAt} > ${since.toISOString()}::timestamptz)::int`,
      appeals: sql<number>`(select count(*) from ${auditLog} where ${auditLog.actorId} = "user"."id" and ${auditLog.action} like 'appeal.%' and ${auditLog.action} <> 'appeal.submit' and ${auditLog.createdAt} > ${since.toISOString()}::timestamptz)::int`,
      reviews: sql<number>`(select count(*) from ${auditLog} where ${auditLog.actorId} = "user"."id" and ${auditLog.action} like 'review.%' and ${auditLog.createdAt} > ${since.toISOString()}::timestamptz)::int`,
      overturned: sql<number>`(select count(*) from ${modAction} where ${modAction.createdBy} = "user"."id" and ${modAction.reviewStatus} = 'overturned' and ${modAction.createdAt} > ${since.toISOString()}::timestamptz)::int`,
    })
    .from(user)
    .where(inArray(user.role, ["owner", "admin", "moderator", "support"]))
    .orderBy(user.username);
}
