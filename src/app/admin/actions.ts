"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { decisionSchema } from "@/lib/validation/report";
import { decide, restorePage } from "@/server/moderation";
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
