import "server-only";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { db } from "@/db";
import { appeal, auditLog, block, message, modAction, profile, report, user } from "@/db/schema";
import {
  AI_FOOTER,
  AI_USER,
  appealPrompt,
  readAppealVerdict,
  readReportVerdict,
  reportPrompt,
  type ReportFacts,
} from "@/lib/ai-judge";
import { actionTitle, isFix, suggestedAction, type AccountAction } from "@/lib/moderation";
import { isModerator, isStaff } from "@/lib/roles";
import type { ModerationAction, ReportReason } from "@/lib/validation/report";
import { decideAppeal } from "./appeals";
import { EnforcementError, notifyOutcome, reinstate, reverse, strikeCount } from "./enforcement";
import { later } from "./automod";
import { applyFix } from "./fixes";
import { getMedia } from "./media";
import { addNote, decide } from "./moderation";

/*
 * Refract's AI moderator. It decides reports (dismiss, or take the content down) and appeals
 * (uphold or overturn) as soon as they come in. Its decisions are final for the person, carry a
 * note saying the AI made them, and go into staff review: staff can reopen any of them.
 *
 * What the AI doesn't do: decide about staff or the owner, appeals against permanent bans, or
 * permanent bans. The account action for a violation comes from the strike ladder, capped at a
 * 30-day ban; the model only chooses what happens to the content.
 */

const TEXT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const VISION_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

type AiBinding = { run(model: string, input: unknown): Promise<unknown> };

async function model(): Promise<AiBinding | null> {
  if (process.env.AI_MODERATION === "off" || process.env.KV_FS_FALLBACK === "1") return null;
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    return ((bindings as { AI?: AiBinding }).AI ?? null) as AiBinding | null;
  } catch {
    return null;
  }
}

/** For tests: a stand-in model. */
let override: AiBinding | null = null;
export function useModelForTests(m: AiBinding | null) {
  override = m;
}

async function ask(prompt: string, image?: { mime: string; bytes: ArrayBuffer }) {
  const ai = override ?? (await model());
  if (!ai) return null;
  let content: unknown = prompt;
  if (image) {
    const bytes = new Uint8Array(image.bytes);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    content = [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: `data:${image.mime};base64,${btoa(bin)}` } },
    ];
  }
  return ai.run(image ? VISION_MODEL : TEXT_MODEL, {
    messages: [{ role: "user", content }],
    max_tokens: 400,
    temperature: 0,
  });
}

/** The account the AI decides as. Made on first use; it has no password and can't sign in. */
export async function ensureAiUser() {
  await db()
    .insert(user)
    .values({
      id: AI_USER.id,
      name: AI_USER.name,
      email: AI_USER.email,
      username: AI_USER.username,
      displayUsername: AI_USER.name,
      emailVerified: false,
    })
    .onConflictDoNothing();
}

const AI_ACTOR = { id: AI_USER.id, role: "moderator" } as const;

const sign = (statement: string) => `${statement.trim()}\n\n${AI_FOOTER}`;

/** Runs a judgement after the response is sent, where Next allows it. */
export function judgeLater(kind: "report" | "appeal", id: string) {
  later(async () => {
    try {
      if (kind === "report") await judgeReport(id);
      else await judgeAppeal(id);
    } catch (e) {
      console.error(`ai judge ${kind}`, e);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Reports

const sender = alias(user, "sender");
const subjectUser = alias(user, "subject_user");
const pageOwner = alias(user, "page_owner");

/** Reasons where a picture may be what's reported, so the AI is shown it. */
const IMAGE_REASONS: ReportReason[] = ["bad_media", "sexual", "violence", "hate", "child_safety"];

export type JudgeResult = "dismissed" | "actioned" | "left";

/** Decides one open report. "left" means staff decide it, with a note saying why. */
export async function judgeReport(reportId: string): Promise<JudgeResult> {
  const [r] = await db()
    .select({
      id: report.id,
      status: report.status,
      reason: report.reason,
      source: report.source,
      details: report.details,
      evidence: report.evidence,
      profileId: report.profileId,
      blockId: report.blockId,
      messageId: report.messageId,
      messageRemoved: message.deletedAt,
      subjectUserId: report.subjectUserId,
      senderId: message.senderId,
      senderRole: sender.role,
      pageOwnerId: profile.userId,
      pageOwnerRole: pageOwner.role,
      subjectRole: subjectUser.role,
      slug: profile.slug,
      displayName: profile.displayName,
      bio: profile.bio,
      avatarKey: profile.avatarKey,
      bannerKey: profile.bannerKey,
      suspendedAt: profile.suspendedAt,
      blockTitle: block.title,
      blockUrl: block.url,
      blockSafety: block.safety,
    })
    .from(report)
    .leftJoin(profile, eq(profile.id, report.profileId))
    .leftJoin(pageOwner, eq(pageOwner.id, profile.userId))
    .leftJoin(block, eq(block.id, report.blockId))
    .leftJoin(message, eq(message.id, report.messageId))
    .leftJoin(sender, eq(sender.id, message.senderId))
    .leftJoin(subjectUser, eq(subjectUser.id, report.subjectUserId))
    .where(eq(report.id, reportId))
    .limit(1);
  if (!r || r.status !== "open") return "left";
  const ownerId = r.senderId ?? r.pageOwnerId ?? r.subjectUserId;
  const ownerRole = r.senderId ? r.senderRole : r.pageOwnerId ? r.pageOwnerRole : r.subjectRole;
  // Contact messages are for support; staff and the owner are judged by people.
  if (!ownerId) return "left";
  if (isStaff(ownerRole)) return "left";
  if (!(await model()) && !override) return "left";

  const [owner] = await db()
    .select({ username: user.username, displayName: profile.displayName, bio: profile.bio })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(eq(user.id, ownerId))
    .orderBy(asc(profile.createdAt))
    .limit(1);
  const links = r.profileId
    ? await db()
        .select({ title: block.title, url: block.url })
        .from(block)
        .where(and(eq(block.profileId, r.profileId), isNotNull(block.url)))
        .orderBy(asc(block.position))
        .limit(15)
    : [];

  // The picture, when the report may be about one.
  const imageKey = IMAGE_REASONS.includes(r.reason) ? (r.avatarKey ?? r.bannerKey) : null;
  const bytes = imageKey ? await getMedia(imageKey).catch(() => null) : null;
  const image = bytes ? (imageKey === r.avatarKey ? "avatar" : "banner") : null;

  const allowed: ModerationAction[] = ["dismiss"];
  if (r.messageId && !r.messageRemoved) allowed.push("remove_message");
  if (r.blockId && r.blockSafety !== "flagged") allowed.push("disable_link");
  if (r.profileId && !r.suspendedAt) allowed.push("suspend_page");
  allowed.push("reset_username", "reset_display_name", "blank_bio");
  if (image === "avatar") allowed.push("remove_avatar");
  if (image === "banner") allowed.push("remove_banner");

  const facts: ReportFacts = {
    reason: r.reason,
    source: r.source,
    details: r.details,
    evidence: r.evidence,
    username: owner?.username ?? null,
    displayName: r.displayName ?? owner?.displayName ?? null,
    bio: r.bio ?? owner?.bio ?? null,
    slug: r.slug,
    link: r.blockId ? { title: r.blockTitle, url: r.blockUrl } : null,
    links: links.map((l) => `${l.title} ${l.url}`),
    image,
    strikes: await strikeCount(ownerId),
    allowed,
  };
  let verdict;
  try {
    const out = await ask(reportPrompt(facts), bytes ? { mime: "image/webp", bytes } : undefined);
    verdict = readReportVerdict(out, allowed);
  } catch (e) {
    console.error("ai judge report", e);
  }
  await ensureAiUser();
  if (!verdict) {
    await addNote(AI_USER.id, r.id, "The AI couldn't decide this one, so it's left for staff.");
    return "left";
  }

  if (verdict.verdict === "no_violation") {
    const res = await decide(
      AI_USER.id,
      { reportId: r.id, action: "dismiss", decision: sign(verdict.statement) },
      { source: "auto" },
    );
    return res.ok ? "dismissed" : "left";
  }

  // Fixes to a name or bio are notes (no strike), as staff do them; anything else follows the
  // strike ladder, but the AI never bans permanently.
  const fixOnly = isFix(verdict.action);
  let account: AccountAction = fixOnly ? "none" : suggestedAction(verdict.rule, facts.strikes);
  if (account === "ban_perm") account = "ban_30d";
  const decision = sign(verdict.statement);
  const res = await decide(
    AI_USER.id,
    { reportId: r.id, action: verdict.action, decision, account, rule: verdict.rule },
    { source: "auto" },
  );
  if (!res.ok) {
    await addNote(
      AI_USER.id,
      r.id,
      `The AI would ${verdict.action.replace(/_/g, " ")} (${verdict.rule}), but: ${res.error} Left for staff.\n\n${verdict.statement}`,
    );
    return "left";
  }
  for (const fix of verdict.also) {
    try {
      await applyFix({
        userId: ownerId,
        action: fix,
        rule: verdict.rule,
        reason: decision,
        source: "auto",
        createdBy: AI_USER.id,
        reportId: r.id,
        profileId: r.profileId,
      });
    } catch (e) {
      if (!(e instanceof EnforcementError)) console.error("ai judge extra fix", e);
    }
  }
  return "actioned";
}

/** Staff take back an AI decision on a report: what it did is undone and the report reopens. */
export async function reopenReport(
  actor: { id: string; role?: string | null },
  reportId: string,
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isModerator(actor.role)) return { ok: false, error: "Only moderators and admins can." };
  const [r] = await db().select().from(report).where(eq(report.id, reportId));
  if (!r) return { ok: false, error: "Report not found." };
  if (r.status === "open") return { ok: false, error: "This report is already open." };
  if (r.handledBy !== AI_USER.id)
    return { ok: false, error: "Only the AI's decisions can be reopened here." };
  const actions = await db()
    .select()
    .from(modAction)
    .where(and(eq(modAction.reportId, r.id), isNull(modAction.reversedAt)));
  for (const a of actions) await reverse(actor.id, a.id, `Reopened: ${note}`);
  await db()
    .update(report)
    .set({ status: "open", decision: null, handledBy: null, handledAt: null })
    .where(eq(report.id, r.id));
  await addNote(actor.id, r.id, `Reopened the AI's decision: ${note}`);
  await db()
    .insert(auditLog)
    .values({
      actorId: actor.id,
      action: "ai.report_reopened",
      targetType: "report",
      targetId: r.id,
      metadata: { note, reversed: actions.map((a) => a.id) },
    });
  const people = [...new Set(actions.map((a) => a.userId))];
  for (const userId of people)
    await notifyOutcome(
      userId,
      "We're taking another look at a decision",
      "A member of the team is reviewing a decision our AI moderator made about your account. It's lifted while they look, and you'll hear from us if anything changes.",
    );
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Appeals

/** Decides one pending appeal. Appeals against permanent bans are left for an admin. */
export async function judgeAppeal(appealId: string): Promise<"upheld" | "overturned" | "left"> {
  const [a] = await db()
    .select({ appeal, action: modAction })
    .from(appeal)
    .innerJoin(modAction, eq(modAction.id, appeal.actionId))
    .where(eq(appeal.id, appealId));
  if (!a || a.appeal.status !== "pending") return "left";
  if (a.action.kind === "ban" && !a.action.endsAt) return "left";
  const [u] = await db().select({ role: user.role }).from(user).where(eq(user.id, a.appeal.userId));
  if (isStaff(u?.role)) return "left";
  if (!(await model()) && !override) return "left";

  const c = a.action.content;
  const evidence = [
    ...a.action.evidence.map((e) => [e.label, e.text, e.url].filter(Boolean).join(": ")),
    ...(c.fix ? [`Before the change: ${c.fix.before ?? "(empty)"}`] : []),
  ];
  let verdict;
  try {
    const out = await ask(
      appealPrompt({
        title: actionTitle(a.action),
        rule: a.action.rule,
        reason: a.action.reason,
        evidence,
        appeal: a.appeal.body,
        strikes: await strikeCount(a.appeal.userId),
      }),
    );
    verdict = readAppealVerdict(out);
  } catch (e) {
    console.error("ai judge appeal", e);
  }
  if (!verdict) return "left";
  await ensureAiUser();
  const res = await decideAppeal(
    AI_ACTOR,
    { id: a.appeal.id, outcome: verdict.outcome, decision: sign(verdict.statement) },
    { ai: true },
  );
  return res.ok ? verdict.outcome : "left";
}

/**
 * Staff take back the AI's decision on an appeal. If it had accepted the appeal, the original
 * action is back in force; either way the appeal waits for staff again.
 */
export async function reopenAppeal(
  actor: { id: string; role?: string | null },
  appealId: string,
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isModerator(actor.role)) return { ok: false, error: "Only moderators and admins can." };
  const [a] = await db().select().from(appeal).where(eq(appeal.id, appealId));
  if (!a) return { ok: false, error: "Appeal not found." };
  if (a.status === "pending") return { ok: false, error: "This appeal is already waiting." };
  if (a.decidedBy !== AI_USER.id)
    return { ok: false, error: "Only the AI's decisions can be reopened here." };
  if (a.status === "overturned") await reinstate(actor.id, a.actionId, `Appeal reopened: ${note}`);
  await db()
    .update(appeal)
    .set({ status: "pending", decision: "", decidedBy: null, decidedAt: null })
    .where(eq(appeal.id, a.id));
  await db()
    .insert(auditLog)
    .values({
      actorId: actor.id,
      action: "ai.appeal_reopened",
      targetType: "appeal",
      targetId: a.id,
      metadata: { note, was: a.status },
    });
  await notifyOutcome(
    a.userId,
    "Your appeal is being looked at again",
    "A member of the team is reviewing the decision our AI moderator made on your appeal. You'll hear from us when they've decided.",
  );
  return { ok: true };
}

/** Lets the AI decide the oldest open reports, for a backlog. */
export async function judgeOpenReports(limit = 10) {
  const open = await db()
    .select({ id: report.id })
    .from(report)
    .where(and(eq(report.status, "open"), isNull(report.claimedBy)))
    .orderBy(asc(report.createdAt))
    .limit(limit);
  const results: JudgeResult[] = [];
  for (const r of open) results.push(await judgeReport(r.id));
  return results;
}
