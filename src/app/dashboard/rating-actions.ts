"use server";

import { revalidatePath } from "next/cache";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { ratingSchema } from "@/lib/validation/rating";
import { audit, recentActions } from "@/server/audit";
import * as ratings from "@/server/ratings";
import { requireUser } from "@/server/session";

const CHANGES_PER_DAY = 20;

export async function rateSite(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = ratingSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  if ((await recentActions(user.id, "rating.save", 86_400_000)) >= CHANGES_PER_DAY)
    return { ok: false, error: "You've changed your rating a lot today. Try again tomorrow." };
  await ratings.saveRating(user.id, parsed.data);
  await audit(user.id, "rating.save");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function unrateSite(): Promise<ActionResult> {
  const user = await requireUser();
  await ratings.removeRating(user.id);
  revalidatePath("/dashboard");
  return { ok: true };
}
