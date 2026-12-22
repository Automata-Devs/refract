import "server-only";
import { disconnect } from "./realtime";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appeal,
  auditLog,
  block,
  message,
  modAction,
  profile,
  user,
  type ModContent,
  type ModEvidence,
} from "@/db/schema";
import { site } from "@/config/site";
import type { Hit } from "@/lib/automod/text";
import {
  ACCOUNT_ACTIONS,
  actionTitle,
  FIXES,
  banEnd,
  RULE_TEXT,
  STRIKE_WINDOW_DAYS,
  suggestedAction,
  type AccountAction,
} from "@/lib/moderation";
import { isOwner } from "@/lib/roles";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { plain } from "@/lib/discord-notice";
import { escapeHtml, layout } from "./auth-emails";
import { tellOnDiscord } from "./discord-notice";
import { sendEmail } from "./email";

/*
 * Account actions, Roblox-style: a warning, a ban for 1–30 days, or a permanent ban, each with
 * the rule, the reasons and the content it was about. The person sees it the next time they open
 * Refract, can't use their account while banned, confirms they've read it, and may appeal once.
 *
 * `user.banned`/`banExpires` always mirror the actions in force: `syncBan` recomputes them, so a
 * reversed or shortened ban never leaves a stale flag behind.
 */

export class EnforcementError extends Error {}

type Row = typeof modAction.$inferSelect;

/** Live strikes: warnings and bans in the last year that weren't reversed. */
export async function strikeCount(userId: string) {
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(modAction)
    .where(
      and(
        eq(modAction.userId, userId),
        inArray(modAction.kind, ["warning", "mute", "ban"]),
        isNull(modAction.reversedAt),
        gt(modAction.createdAt, new Date(Date.now() - STRIKE_WINDOW_DAYS * 86_400_000)),
      ),
    );
  return n;
}

/** What the ladder suggests for this person and rule, with their current strikes. */
export async function suggestion(userId: string, rule: ReportReason) {
  const strikes = await strikeCount(userId);
  return { strikes, action: suggestedAction(rule, strikes) };
}

const inForce = (now = new Date()) =>
  and(
    eq(modAction.kind, "ban"),
    isNull(modAction.reversedAt),
    or(isNull(modAction.endsAt), gt(modAction.endsAt, now)),
  );

/** When a mute on sending messages ends, or null if they aren't muted. */
export async function mutedUntil(userId: string): Promise<Date | null> {
  const [row] = await db()
    .select({ endsAt: modAction.endsAt })
    .from(modAction)
    .where(
      and(
        eq(modAction.userId, userId),
        eq(modAction.kind, "mute"),
        isNull(modAction.reversedAt),
        gt(modAction.endsAt, new Date()),
      ),
    )
    .orderBy(desc(modAction.endsAt))
    .limit(1);
  return row?.endsAt ?? null;
}

/** Makes `user.banned` match the bans in force: the longest one wins, permanent beats all. */
export async function syncBan(userId: string) {
  const bans = await db()
    .select({ endsAt: modAction.endsAt, reason: modAction.reason })
    .from(modAction)
    .where(and(eq(modAction.userId, userId), inForce()));
  const permanent = bans.find((b) => !b.endsAt);
  const longest = permanent ?? bans.sort((a, b) => b.endsAt!.getTime() - a.endsAt!.getTime())[0];
  await db()
    .update(user)
    .set(
      longest
        ? { banned: true, banExpires: longest.endsAt, banReason: longest.reason }
        : { banned: false, banExpires: null, banReason: null },
    )
    .where(eq(user.id, userId));
}

export type IssueInput = {
  userId: string;
  action: AccountAction;
  rule: ReportReason;
  reason: string;
  evidence?: ModEvidence[];
  content?: ModContent;
  source: "auto" | "staff";
  /** A note the person still has to read (profile fixes); other notes are just history. */
  notice?: boolean;
  createdBy?: string | null;
  reportId?: string | null;
};

/** Records an action, applies a ban, and emails the person. Returns the action's id. */
export async function issueAction(input: IssueInput): Promise<string | null> {
  const def = ACCOUNT_ACTIONS[input.action];
  if (!def.kind) return null;
  const [target] = await db()
    .select({ role: user.role, email: user.email })
    .from(user)
    .where(eq(user.id, input.userId));
  if (!target) throw new EnforcementError("That account no longer exists.");
  if (isOwner(target.role)) throw new EnforcementError("The owner's account can't be actioned.");
  const now = new Date();
  const [row] = await db()
    .insert(modAction)
    .values({
      userId: input.userId,
      kind: def.kind,
      rule: input.rule,
      reason: input.reason,
      evidence: input.evidence ?? [],
      content: input.content ?? {},
      endsAt: def.kind === "ban" || def.kind === "mute" ? banEnd(input.action, now) : null,
      source: input.source,
      createdBy: input.createdBy ?? null,
      reportId: input.reportId ?? null,
      // A content-only note needs no "I understand"; it's in their history and dashboard.
      acknowledgedAt: def.kind === "note" && !input.notice ? now : null,
      createdAt: now,
    })
    .returning();
  await db()
    .insert(auditLog)
    .values({
      actorId: input.createdBy ?? null,
      action: `enforcement.${input.action}`,
      targetType: "user",
      targetId: input.userId,
      metadata: { actionId: row!.id, rule: input.rule, source: input.source },
    });
  if (def.kind === "ban") {
    await syncBan(input.userId);
    await disconnect(input.userId);
  }
  await notify(target.email, row!).catch((e) => console.error("enforcement email", e));
  return row!.id;
}

/**
 * Auto-mod's own warning, for someone who kept trying to post what it refused. One per day.
 * Staff see it first in the review queue.
 */
export async function autoWarn(userId: string, hit: Hit, since: Date) {
  const [recent] = await db()
    .select({ id: modAction.id })
    .from(modAction)
    .where(
      and(
        eq(modAction.userId, userId),
        eq(modAction.source, "auto"),
        gt(modAction.createdAt, since),
      ),
    )
    .limit(1);
  if (recent) return;
  const [u] = await db().select({ role: user.role }).from(user).where(eq(user.id, userId));
  if (!u || isOwner(u.role)) return;
  await issueAction({
    userId,
    action: "warning",
    rule: hit.rule,
    source: "auto",
    reason: `You tried several times today to post something our filters don't allow (${REPORT_REASONS[hit.rule].toLowerCase()}). Each attempt was stopped and nothing was posted. Please read the rule below. If it happens again, a member of staff will look at your account.`,
    evidence: [{ label: "What was stopped", text: hit.message }],
  });
}

// ---------------------------------------------------------------------------------------------
// What the person sees

export type ActionView = Row & {
  title: string;
  inForce: boolean;
  appeal: { id: string; status: string; decision: string; decidedAt: Date | null } | null;
};

function view(r: Row, a: ActionView["appeal"]): ActionView {
  return {
    ...r,
    title: actionTitle(r),
    inForce: r.kind === "ban" && !r.reversedAt && (!r.endsAt || r.endsAt > new Date()),
    appeal: a,
  };
}

/** Everything ever decided about the account, newest first, with any appeal. */
export async function history(userId: string): Promise<ActionView[]> {
  const rows = await db()
    .select({
      action: modAction,
      appealId: appeal.id,
      appealStatus: appeal.status,
      appealDecision: appeal.decision,
      appealDecidedAt: appeal.decidedAt,
    })
    .from(modAction)
    .leftJoin(appeal, eq(appeal.actionId, modAction.id))
    .where(eq(modAction.userId, userId))
    .orderBy(desc(modAction.createdAt))
    .limit(50);
  return rows.map((r) =>
    view(
      r.action,
      r.appealId
        ? {
            id: r.appealId,
            status: r.appealStatus!,
            decision: r.appealDecision ?? "",
            decidedAt: r.appealDecidedAt,
          }
        : null,
    ),
  );
}

/**
 * Actions the person must see before using Refract: a ban in force, or a warning or finished ban
 * they haven't confirmed. Cheap: called on every dashboard request.
 */
export async function pendingNotice(userId: string) {
  const [row] = await db()
    .select({ id: modAction.id })
    .from(modAction)
    .where(
      and(
        eq(modAction.userId, userId),
        isNull(modAction.reversedAt),
        or(isNull(modAction.acknowledgedAt), inForce()),
      ),
    )
    .limit(1);
  return !!row;
}

/** "I understand": only once a ban is over. Lifts the account flag if nothing else holds it. */
export async function acknowledge(userId: string, actionId: string) {
  const [r] = await db()
    .select()
    .from(modAction)
    .where(and(eq(modAction.id, actionId), eq(modAction.userId, userId)));
  if (!r) throw new EnforcementError("That notice doesn't exist.");
  if (view(r, null).inForce)
    throw new EnforcementError("You can reactivate your account when the ban ends.");
  await db()
    .update(modAction)
    .set({ acknowledgedAt: new Date() })
    .where(and(eq(modAction.id, actionId), isNull(modAction.acknowledgedAt)));
  await syncBan(userId);
}

// ---------------------------------------------------------------------------------------------
// Undoing and changing actions (reviews and appeals)

/** Puts back what the action hid: the page, the link, a fixed profile field. */
async function restoreContent(userId: string, c: ModContent) {
  if (c.fix) await (await import("./fixes")).undoFix(userId, c);
  if (c.pageSuspended && c.profileId)
    await db().update(profile).set({ suspendedAt: null }).where(eq(profile.id, c.profileId));
  if (c.linkDisabled && c.blockId)
    await db()
      .update(block)
      .set({ safety: "unchecked", safetyCheckedAt: null })
      .where(eq(block.id, c.blockId));
}

/** Reverses an action: no longer a strike, content restored, ban lifted, person emailed. */
export async function reverse(actorId: string, actionId: string, note: string) {
  const [r] = await db().select().from(modAction).where(eq(modAction.id, actionId));
  if (!r) throw new EnforcementError("Action not found.");
  if (r.reversedAt) throw new EnforcementError("This action was already reversed.");
  await db()
    .update(modAction)
    .set({ reversedAt: new Date(), acknowledgedAt: r.acknowledgedAt ?? new Date() })
    .where(eq(modAction.id, actionId));
  await restoreContent(r.userId, r.content);
  await syncBan(r.userId);
  await db()
    .insert(auditLog)
    .values({
      actorId,
      action: "enforcement.reverse",
      targetType: "mod_action",
      targetId: actionId,
      metadata: { userId: r.userId, note },
    });
}

/**
 * Undoes a reversal (a reopened appeal the AI had accepted): the action counts again, its content
 * is taken down again and any ban is back in force until staff decide.
 */
export async function reinstate(actorId: string, actionId: string, note: string) {
  const [r] = await db().select().from(modAction).where(eq(modAction.id, actionId));
  if (!r) throw new EnforcementError("Action not found.");
  if (!r.reversedAt) return;
  await db().update(modAction).set({ reversedAt: null }).where(eq(modAction.id, actionId));
  const c = r.content;
  if (c.fix) await (await import("./fixes")).redoFix(r.userId, c);
  if (c.pageSuspended && c.profileId)
    await db().update(profile).set({ suspendedAt: new Date() }).where(eq(profile.id, c.profileId));
  if (c.linkDisabled && c.blockId)
    await db()
      .update(block)
      .set({ safety: "flagged", safetyCheckedAt: new Date() })
      .where(eq(block.id, c.blockId));
  await syncBan(r.userId);
  await db()
    .insert(auditLog)
    .values({
      actorId,
      action: "enforcement.reinstate",
      targetType: "mod_action",
      targetId: actionId,
      metadata: { userId: r.userId, note },
    });
}

/** Lowers an action to a lighter one (appeals): a ban becomes a shorter ban or a warning. */
export async function reduce(actorId: string, actionId: string, to: AccountAction) {
  const def = ACCOUNT_ACTIONS[to];
  if (def.kind !== "warning" && def.kind !== "ban")
    throw new EnforcementError("Choose a warning or a shorter ban.");
  const [r] = await db().select().from(modAction).where(eq(modAction.id, actionId));
  if (!r) throw new EnforcementError("Action not found.");
  const endsAt = def.kind === "ban" ? banEnd(to, r.createdAt) : null;
  const heavier =
    r.kind === "warning" ||
    r.kind === "note" ||
    (r.kind === "mute" && def.kind === "ban") ||
    (def.kind === "ban" && (!endsAt || (r.endsAt && endsAt > r.endsAt)));
  if (heavier) throw new EnforcementError("A reduction has to be lighter than the original.");
  await db().update(modAction).set({ kind: def.kind, endsAt }).where(eq(modAction.id, actionId));
  await syncBan(r.userId);
  await db()
    .insert(auditLog)
    .values({
      actorId,
      action: "enforcement.reduce",
      targetType: "mod_action",
      targetId: actionId,
      metadata: { userId: r.userId, to },
    });
}

// ---------------------------------------------------------------------------------------------
// Telling the person: by email, and by Discord DM if they linked it

async function notify(email: string, r: Row) {
  const title = actionTitle(r);
  const what =
    r.kind === "mute"
      ? `You can't send messages until ${r.endsAt!.toUTCString()}. Your page and account work as normal.`
      : r.content.fix
        ? FIXES[r.content.fix.action].text
        : r.kind === "note"
          ? "We removed some of your content because it breaks our rules. This isn't a strike on your account."
          : r.kind === "warning"
            ? "Your account received a warning."
            : r.endsAt
              ? `Your account is banned until ${r.endsAt.toUTCString()}.`
              : "Your account is permanently banned.";
  const sent = sendEmail({
    to: email,
    subject: `${site.name}: ${title}`,
    ...layout(
      title,
      `${what}<br><br><strong>Rule:</strong> ${escapeHtml(REPORT_REASONS[r.rule])}. ${escapeHtml(RULE_TEXT[r.rule])}<br><br><strong>Why:</strong> ${escapeHtml(r.reason)}<br><br>If you think we got it wrong, you can appeal once from the link below.`,
      "See details and appeal",
      `${site.url}/moderation`,
      "You're getting this because of a moderation decision on your Refract account.",
    ),
  });
  const dm = tellOnDiscord(r.userId, {
    title,
    body: what,
    rule: `${REPORT_REASONS[r.rule]}. ${RULE_TEXT[r.rule]}`,
    reason: r.reason,
    tone: r.kind === "ban" ? "bad" : "warn",
    button: { label: "See details and appeal", path: "/moderation" },
  });
  // One failing doesn't stop the other; the caller logs a failed email.
  await Promise.all([sent, dm]);
}

/** Email and DM for a changed decision (review or appeal). */
export async function notifyOutcome(userId: string, title: string, body: string) {
  const [u] = await db().select({ email: user.email }).from(user).where(eq(user.id, userId));
  if (!u) return;
  const email = sendEmail({
    to: u.email,
    subject: `${site.name}: ${title}`,
    ...layout(
      title,
      escapeHtml(body),
      "Open your moderation history",
      `${site.url}/moderation`,
      "You're getting this because of a moderation decision on your Refract account.",
    ),
  }).catch((e) => console.error("enforcement email", e));
  await Promise.all([
    email,
    tellOnDiscord(userId, {
      title,
      body: plain(body),
      tone: "info",
      button: { label: "Open your moderation history", path: "/moderation" },
    }),
  ]);
}

/** Message ids for evidence: the text of a reported message as it was. */
export async function messageText(id: number) {
  const [m] = await db().select({ body: message.body }).from(message).where(eq(message.id, id));
  return m?.body ?? null;
}
