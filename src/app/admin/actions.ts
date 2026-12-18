"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { decisionSchema } from "@/lib/validation/report";
import { decide, restorePage } from "@/server/moderation";
import { BADGE_IDS } from "@/lib/validation/details";
import { usernameSchema } from "@/lib/validation/username";
import { audit } from "@/server/audit";
import { setBadges } from "@/server/profiles";
import { requireAdmin } from "@/server/session";

export async function decideReport(input: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const result = await decide(admin.id, parsed.data);
  if (result.ok) revalidatePath("/admin");
  return result;
}

const restoreSchema = z.object({
  profileId: z.uuid(),
  reason: z.string().trim().min(5, "Say why the page is restored").max(1000),
});

export async function restoreReportedPage(input: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = restoreSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  await restorePage(admin.id, parsed.data.profileId, parsed.data.reason);
  revalidatePath("/admin");
  return { ok: true };
}

const badgesSchema = z.object({
  slug: usernameSchema,
  badges: z.array(z.enum(BADGE_IDS)).max(BADGE_IDS.length),
});

export async function setProfileBadges(input: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = badgesSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const badges = [...new Set(parsed.data.badges)];
  const row = await setBadges(parsed.data.slug, badges);
  if (!row) return { ok: false, error: "No page with that username" };
  await audit(admin.id, "profile.badges", { type: "profile", id: row.id }, { badges });
  revalidatePath(`/${row.slug}`);
  revalidatePath("/admin");
  return { ok: true };
}
