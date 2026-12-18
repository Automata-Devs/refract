"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { MEDIA_KEY } from "@/lib/media";
import { BADGE_IDS } from "@/lib/validation/details";
import { idSchema } from "@/lib/validation/profile";
import { decisionSchema } from "@/lib/validation/report";
import { usernameSchema } from "@/lib/validation/username";
import * as admin from "@/server/admin";
import { audit } from "@/server/audit";
import { decide, restorePage } from "@/server/moderation";
import { setBadges } from "@/server/profiles";
import { requireAdmin } from "@/server/session";

/** Every action re-checks the admin role on the server; the UI hiding buttons is not security. */
async function guarded<S extends z.ZodType>(
  schema: S,
  input: unknown,
  fn: (adminId: string, data: z.infer<S>) => Promise<ActionResult | void>,
): Promise<ActionResult> {
  const me = await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await fn(me.id, parsed.data);
  revalidatePath("/admin", "layout");
  return res ?? { ok: true };
}

const reason = z
  .string()
  .trim()
  .min(10, "Write a reason of at least 10 characters. The owner sees it.")
  .max(2000);
const note = z.string().trim().max(2000).default("");
const userId = z.string().min(1).max(100);

export async function decideReport(input: unknown) {
  return guarded(decisionSchema, input, (id, data) => decide(id, data));
}

export async function restoreReportedPage(input: unknown) {
  return guarded(z.object({ profileId: idSchema, reason }), input, async (id, d) => {
    await restorePage(id, d.profileId, d.reason);
  });
}

export async function setProfileBadges(input: unknown) {
  const schema = z.object({
    slug: usernameSchema,
    badges: z.array(z.enum(BADGE_IDS)).max(BADGE_IDS.length),
  });
  return guarded(schema, input, async (id, d) => {
    const badges = [...new Set(d.badges)];
    const row = await setBadges(d.slug, badges);
    if (!row) return { ok: false, error: "No page with that username" };
    await audit(id, "profile.badges", { type: "profile", id: row.id }, { badges });
    revalidatePath(`/${row.slug}`);
  });
}

export async function banUser(input: unknown) {
  return guarded(z.object({ userId, reason }), input, async (id, d) => {
    const res = await admin.banUser(id, d.userId, d.reason);
    if (!res.ok) return res;
  });
}

export async function unbanUser(input: unknown) {
  return guarded(z.object({ userId, reason: note }), input, async (id, d) => {
    await admin.unbanUser(id, d.userId, d.reason);
  });
}

export async function revokeSessions(input: unknown) {
  return guarded(z.object({ userId }), input, async (id, d) => {
    const res = await admin.revokeSessions(id, d.userId);
    if (!res.ok) return res;
  });
}

export async function verifyEmail(input: unknown) {
  return guarded(z.object({ userId }), input, async (id, d) => {
    await admin.verifyEmail(id, d.userId);
  });
}

export async function setRole(input: unknown) {
  return guarded(z.object({ userId, role: z.enum(["admin", "user"]) }), input, async (id, d) => {
    const res = await admin.setRole(id, d.userId, d.role);
    if (!res.ok) return res;
  });
}

export async function addNote(input: unknown) {
  return guarded(
    z.object({ userId, reason: z.string().trim().min(2, "Write a note").max(2000) }),
    input,
    async (id, d) => {
      await admin.addNote(id, d.userId, d.reason);
    },
  );
}

export async function deleteUser(input: unknown) {
  const res = await guarded(
    z.object({ userId, reason, confirm: z.string() }),
    input,
    async (id, d) => {
      const detail = await admin.getUserDetail(d.userId);
      if (!detail) return { ok: false, error: "User not found." };
      const expected = detail.user.username ?? detail.user.email;
      if (d.confirm.trim() !== expected) {
        return { ok: false, error: `Type ${expected} to confirm.` };
      }
      const r = await admin.deleteUser(id, d.userId, d.reason);
      if (!r.ok) return r;
    },
  );
  if (res.ok) redirect("/admin/users?deleted=1");
  return res;
}

export async function suspendPage(input: unknown) {
  return guarded(z.object({ profileId: idSchema, reason }), input, async (id, d) => {
    await admin.suspendPage(id, d.profileId, d.reason);
  });
}

export async function flagLink(input: unknown) {
  return guarded(z.object({ blockId: idSchema, reason }), input, async (id, d) => {
    if (!(await admin.setLinkSafety(id, d.blockId, "flagged", d.reason)))
      return { ok: false, error: "Link not found." };
  });
}

export async function clearLink(input: unknown) {
  return guarded(z.object({ blockId: idSchema, reason: note }), input, async (id, d) => {
    if (!(await admin.setLinkSafety(id, d.blockId, "safe", d.reason)))
      return { ok: false, error: "Link not found." };
  });
}

export async function removeMedia(input: unknown) {
  return guarded(z.object({ key: z.string().regex(MEDIA_KEY), reason }), input, async (id, d) => {
    await admin.removeMedia(id, d.key, d.reason);
  });
}
