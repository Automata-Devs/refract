"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { MEDIA_KEY } from "@/lib/media";
import { GRANTED_BADGE_IDS } from "@/lib/validation/details";
import { idSchema } from "@/lib/validation/profile";
import {
  decisionSchema,
  noteSchema,
  REPORT_REASONS,
  type ReportReason,
} from "@/lib/validation/report";
import { ACCOUNT_ACTION_KEYS, FIX_KEYS } from "@/lib/moderation";
import * as ai from "@/server/ai-judge";
import * as appeals from "@/server/appeals";
import * as moderation from "@/server/moderation";
import { usernameSchema } from "@/lib/validation/username";
import { decisionSchema as applicationDecision } from "@/lib/validation/applications";
import * as admin from "@/server/admin";
import * as applications from "@/server/applications";
import { audit } from "@/server/audit";
import { authEmails } from "@/server/auth-emails";
import { sendEmail } from "@/server/email";
import * as invites from "@/server/invites";
import { env } from "@/lib/env";
import { decide, restorePage } from "@/server/moderation";
import { setBadges } from "@/server/profiles";
import { isAdmin, isModerator, isOwner } from "@/lib/roles";
import { requireAdmin, requireModerator, requireStaff } from "@/server/session";

type Me = { id: string; role?: string | null };

/**
 * Every action re-checks the role on the server; the UI hiding buttons is not security. `staff`
 * actions are open to moderators and admins (not support); `admin` ones need admin or owner.
 */
async function run<S extends z.ZodType>(
  check: () => Promise<Me>,
  schema: S,
  input: unknown,
  fn: (me: Me, data: z.infer<S>) => Promise<ActionResult | void>,
): Promise<ActionResult> {
  const me = await check();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await fn(me, parsed.data);
  revalidatePath("/admin", "layout");
  return res ?? { ok: true };
}

const staff = <S extends z.ZodType>(
  schema: S,
  input: unknown,
  fn: (me: Me, data: z.infer<S>) => Promise<ActionResult | void>,
) => run(requireModerator, schema, input, fn);

const adminOnly = <S extends z.ZodType>(
  schema: S,
  input: unknown,
  fn: (me: Me, data: z.infer<S>) => Promise<ActionResult | void>,
) => run(requireAdmin, schema, input, fn);

const reason = z
  .string()
  .trim()
  .min(10, "Write a reason of at least 10 characters. The owner sees it.")
  .max(2000);
const note = z.string().trim().max(2000).default("");
const userId = z.string().min(1).max(100);

export async function decideReport(input: unknown) {
  // Support staff answer contact messages: they can close those, and nothing else.
  return run(requireStaff, decisionSchema, input, async (me, data) => {
    if (data.account === "ban_perm" && !isAdmin(me.role))
      return { ok: false, error: "Only an admin can ban someone permanently. Escalate it." };
    return decide(me.id, data, { supportOnly: !isModerator(me.role), owner: isOwner(me.role) });
  });
}

export async function restoreReportedPage(input: unknown) {
  return staff(z.object({ profileId: idSchema, reason }), input, async (me, d) => {
    const guard = await admin.guardContent(me, await admin.ownerOfContent(d));
    if (!guard.ok) return guard;
    await restorePage(me.id, d.profileId, d.reason);
  });
}

export async function setProfileBadges(input: unknown) {
  const schema = z.object({
    slug: usernameSchema,
    badges: z.array(z.enum(GRANTED_BADGE_IDS)).max(GRANTED_BADGE_IDS.length),
  });
  return adminOnly(schema, input, async (me, d) => {
    const badges = [...new Set(d.badges)];
    const row = await setBadges(d.slug, badges);
    if (!row) return { ok: false, error: "No page with that username" };
    await audit(me.id, "profile.badges", { type: "profile", id: row.id }, { badges });
    revalidatePath(`/${row.slug}`);
    return { ok: true, message: "Badges saved." };
  });
}

const reasonKeys = Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]];

export async function banUser(input: unknown) {
  const schema = z.object({
    userId,
    action: z.enum(ACCOUNT_ACTION_KEYS),
    rule: z.enum(reasonKeys),
    reason: z
      .string()
      .trim()
      .min(20, "Write the reasons they'll see (at least 20 characters)")
      .max(4000),
  });
  return staff(schema, input, async (me, d) => {
    if (d.action === "none") return { ok: false, error: "Choose an action." };
    if (d.action === "ban_perm" && !isAdmin(me.role))
      return { ok: false, error: "Only an admin can ban someone permanently." };
    const res = await admin.banUser(me.id, d.userId, d);
    if (!res.ok) return res;
  });
}

export async function fixProfile(input: unknown) {
  const schema = z.object({
    userId,
    action: z.enum(FIX_KEYS),
    rule: z.enum(reasonKeys),
    value: z.string().max(64).optional(),
    profileId: z.string().max(100).optional(),
    reason: z
      .string()
      .trim()
      .min(20, "Write the reasons they'll see (at least 20 characters)")
      .max(4000),
  });
  return staff(schema, input, async (me, d) => {
    const res = await admin.fixProfile(me.id, d.userId, d);
    if (!res.ok) return res;
  });
}

export async function removeAction(input: unknown) {
  const schema = z.object({
    actionId: z.uuid(),
    reason: z
      .string()
      .trim()
      .min(10, "Say why in at least 10 characters. They'll read it.")
      .max(2000),
  });
  return staff(schema, input, async (me, d) => {
    const res = await admin.removeAction(me, d.actionId, d.reason);
    if (!res.ok) return res;
  });
}

export async function claimReport(input: unknown) {
  return run(requireStaff, z.object({ reportId: z.uuid(), take: z.boolean() }), input, (me, d) =>
    moderation.claim(me.id, d.reportId, d.take),
  );
}

export async function addReportNote(input: unknown) {
  return run(requireStaff, noteSchema, input, (me, d) =>
    moderation.addNote(me.id, d.reportId, d.body),
  );
}

export async function escalateReport(input: unknown) {
  const schema = z.object({
    reportId: z.uuid(),
    up: z.boolean(),
    note: z.string().trim().min(5, "Say why in a few words").max(1000),
  });
  return run(requireStaff, schema, input, (me, d) =>
    moderation.escalate(me.id, d.reportId, d.up, d.note),
  );
}

export async function decideAppeal(input: unknown) {
  const schema = z.object({
    id: z.uuid(),
    outcome: z.enum(["upheld", "reduced", "overturned"]),
    reduceTo: z.enum(ACCOUNT_ACTION_KEYS).optional(),
    decision: z.string().trim().max(4000),
  });
  return staff(schema, input, async (me, d) => {
    const res = await appeals.decideAppeal(me, d);
    if (!res.ok) return res;
  });
}

export async function reviewDecision(input: unknown) {
  const schema = z.object({
    id: z.uuid(),
    verdict: z.enum(["confirmed", "overturned"]),
    note: z.string().trim().max(2000).default(""),
  });
  return staff(schema, input, async (me, d) => {
    const res = await appeals.reviewDecision(me, d);
    if (!res.ok) return res;
  });
}

export async function unbanUser(input: unknown) {
  return staff(z.object({ userId, reason: note }), input, async (me, d) => {
    const res = await admin.unbanUser(me, d.userId, d.reason);
    if (!res.ok) return res;
  });
}

export async function revokeSessions(input: unknown) {
  return staff(z.object({ userId }), input, async (me, d) => {
    const res = await admin.revokeSessions(me, d.userId);
    if (!res.ok) return res;
  });
}

const ticketNote = z.string().trim().min(10, "Say why, in at least 10 characters.").max(500);

export async function sendPasswordReset(input: unknown) {
  return staff(z.object({ userId, reason: ticketNote }), input, async (me, d) => {
    const res = await admin.sendPasswordReset(me, d.userId, d.reason);
    if (!res.ok) return res;
  });
}

export async function forcePasswordReset(input: unknown) {
  return adminOnly(z.object({ userId, reason: ticketNote }), input, async (me, d) => {
    const res = await admin.forcePasswordReset(me, d.userId, d.reason);
    if (!res.ok) return res;
  });
}

export async function disableTwoFactor(input: unknown) {
  return adminOnly(z.object({ userId, reason: ticketNote }), input, async (me, d) => {
    const res = await admin.disableTwoFactor(me, d.userId, d.reason);
    if (!res.ok) return res;
  });
}

export async function verifyEmail(input: unknown) {
  return adminOnly(z.object({ userId }), input, async (me, d) => {
    await admin.verifyEmail(me.id, d.userId);
  });
}

export async function setPlusGift(input: unknown) {
  return adminOnly(
    z.object({ userId, gift: z.boolean(), reason: ticketNote }),
    input,
    async (me, d) => {
      await admin.setPlusGift(me.id, d.userId, d.gift, d.reason);
    },
  );
}

export async function setRole(input: unknown) {
  return adminOnly(
    z.object({ userId, role: z.enum(admin.ASSIGNABLE_ROLES) }),
    input,
    async (me, d) => {
      const res = await admin.setRole(me, d.userId, d.role);
      if (!res.ok) return res;
    },
  );
}

export async function addNote(input: unknown) {
  return staff(
    z.object({ userId, reason: z.string().trim().min(2, "Write a note").max(2000) }),
    input,
    async (me, d) => {
      await admin.addNote(me.id, d.userId, d.reason);
    },
  );
}

export async function deleteUser(input: unknown) {
  const res = await adminOnly(
    z.object({ userId, reason, confirm: z.string() }),
    input,
    async (me, d) => {
      const detail = await admin.getUserDetail(d.userId);
      if (!detail) return { ok: false, error: "User not found." };
      const expected = detail.user.username ?? detail.user.email;
      if (d.confirm.trim() !== expected) {
        return { ok: false, error: `Type ${expected} to confirm.` };
      }
      const r = await admin.deleteUser(me.id, d.userId, d.reason);
      if (!r.ok) return r;
    },
  );
  if (res.ok) redirect("/admin/users?deleted=1");
  return res;
}

export async function suspendPage(input: unknown) {
  return staff(z.object({ profileId: idSchema, reason }), input, async (me, d) => {
    const res = await admin.suspendPage(me.id, d.profileId, d.reason);
    if (!res.ok) return res;
  });
}

export async function flagLink(input: unknown) {
  return staff(z.object({ blockId: idSchema, reason }), input, async (me, d) => {
    const guard = await admin.guardContent(me, await admin.ownerOfContent(d));
    if (!guard.ok) return guard;
    if (!(await admin.setLinkSafety(me.id, d.blockId, "flagged", d.reason)))
      return { ok: false, error: "Link not found." };
  });
}

export async function clearLink(input: unknown) {
  return staff(z.object({ blockId: idSchema, reason: note }), input, async (me, d) => {
    const guard = await admin.guardContent(me, await admin.ownerOfContent(d));
    if (!guard.ok) return guard;
    if (!(await admin.setLinkSafety(me.id, d.blockId, "safe", d.reason)))
      return { ok: false, error: "Link not found." };
  });
}

/** Runs the link scanner on one link now. */
export async function scanLink(input: unknown) {
  return staff(z.object({ blockId: idSchema }), input, async (_me, d) => {
    const { scanBlock, SCAN_RESULT } = await import("@/server/link-scan");
    const result = await scanBlock(d.blockId);
    revalidatePath("/admin/links");
    return { ok: true, message: SCAN_RESULT[result] };
  });
}

export async function removeMedia(input: unknown) {
  return staff(z.object({ key: z.string().regex(MEDIA_KEY), reason }), input, async (me, d) => {
    const guard = await admin.guardContent(me, await admin.ownerOfContent({ mediaKey: d.key }));
    if (!guard.ok) return guard;
    await admin.removeMedia(me.id, d.key, d.reason);
  });
}

// Closed beta -------------------------------------------------------------------------------

export async function createInviteCodes(input: unknown) {
  const schema = z.object({
    count: z.coerce.number().int().min(1).max(50),
    maxUses: z.coerce.number().int().min(1).max(10_000),
    note: z.string().trim().max(200).default(""),
    expiresInDays: z.coerce.number().int().min(0).max(365).default(0),
  });
  return adminOnly(schema, input, async (me, d) => {
    const codes = await invites.createInvites(me.id, {
      ...d,
      expiresInDays: d.expiresInDays || null,
    });
    revalidatePath("/admin/invites");
    return { ok: true, message: codes.join("\n") };
  });
}

export async function revokeInviteCode(input: unknown) {
  return adminOnly(z.object({ code: z.string().min(1).max(40) }), input, async (me, d) => {
    if (!(await invites.revokeInvite(me.id, d.code)))
      return { ok: false, error: "That code is already revoked." };
  });
}

export async function sendWaitlistInvite(input: unknown) {
  return adminOnly(z.object({ id: z.string().min(1).max(100) }), input, async (me, d) => {
    const sent = await invites.inviteFromWaitlist(me.id, d.id);
    if (!sent) return { ok: false, error: "That person isn't on the waitlist any more." };
    const url = invites.inviteUrl(env().NEXT_PUBLIC_APP_URL, sent.code, sent.username);
    try {
      await sendEmail({ to: sent.email, ...authEmails.invite(url, sent.code) });
      return { ok: true, message: `Invite emailed to ${sent.email}.` };
    } catch {
      // Email may not be set up yet (Firebase only carries auth emails). The invite still exists.
      return {
        ok: true,
        message: `Email couldn't be sent, so send this link to ${sent.email} yourself: ${url}`,
      };
    }
  });
}

export async function removeWaitlistEntry(input: unknown) {
  return adminOnly(z.object({ id: z.string().min(1).max(100) }), input, async (me, d) => {
    if (!(await invites.removeFromWaitlist(me.id, d.id)))
      return { ok: false, error: "That entry is already gone." };
  });
}

export async function decideApplication(input: unknown) {
  return adminOnly(applicationDecision, input, async (me, d) => {
    const res = await applications.decideApplication(me, d);
    if (!res.ok) return res;
    revalidatePath("/dashboard/apply");
  });
}

// ---------------------------------------------------------------------------------------------
// The AI moderator

/** Asks the AI to decide one open report now (for reports filed before it was switched on). */
export async function aiDecideReport(input: unknown) {
  return staff(z.object({ reportId: z.uuid() }), input, async (_me, d) => {
    const res = await ai.judgeReport(d.reportId);
    if (res === "left")
      return {
        ok: false,
        error:
          "The AI left this one for staff. Its note on the report says why, if it got that far.",
      };
    return {
      ok: true,
      message: res === "dismissed" ? "Dismissed by the AI." : "Actioned by the AI.",
    };
  });
}

/** The oldest open, unclaimed reports, up to ten at a time. */
export async function aiDecideOpenReports(input: unknown) {
  return adminOnly(z.object({}), input ?? {}, async () => {
    const results = await ai.judgeOpenReports(10);
    const n = (k: string) => results.filter((r) => r === k).length;
    return {
      ok: true,
      message: `${n("dismissed")} dismissed, ${n("actioned")} actioned, ${n("left")} left for staff.`,
    };
  });
}

/** Sends the Discord app's slash commands to Discord, replacing what's registered. */
export async function registerDiscordCommands(input: unknown) {
  return adminOnly(z.object({}), input ?? {}, async (me) => {
    const { registerCommands } = await import("@/server/discord");
    try {
      const names = await registerCommands();
      await audit(
        me.id,
        "admin.discord_commands",
        { type: "app", id: "discord" },
        { commands: names },
      );
      return { ok: true, message: `Registered ${names.map((n) => `/${n}`).join(" and ")}.` };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Discord refused." };
    }
  });
}

export async function reopenAiReport(input: unknown) {
  return staff(z.object({ reportId: z.uuid(), reason }), input, async (me, d) => {
    const res = await ai.reopenReport(me, d.reportId, d.reason);
    if (!res.ok) return res;
  });
}

export async function reopenAiAppeal(input: unknown) {
  return staff(z.object({ id: z.uuid(), reason }), input, async (me, d) => {
    const res = await ai.reopenAppeal(me, d.id, d.reason);
    if (!res.ok) return res;
  });
}
