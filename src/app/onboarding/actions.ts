"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { profileDetailsSchema } from "@/lib/validation/profile";
import { usernameSchema } from "@/lib/validation/username";
import { auth } from "@/server/auth";
import { HUMAN_CHECK_FAILED } from "@/lib/human-check";
import { saveHeardFrom } from "@/server/heard-from";
import { isHuman } from "@/server/turnstile";
import { createProfileForUser, getOwnProfile, isSlugTaken } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { lengthProblem } from "@/server/usernames";

/** Their provider's name if it fits our rules, otherwise the username they picked. */
async function safeDisplayName(user: { id: string; name?: string | null }, username: string) {
  const parsed = profileDetailsSchema.safeParse({ displayName: user.name ?? "", bio: "" });
  if (!parsed.success) return username;
  const { check } = await import("@/server/automod");
  const verdict = await check({ displayName: parsed.data.displayName });
  return verdict.block ? username : parsed.data.displayName;
}

/** For OAuth sign-ups, which arrive without a username. The account is no use until this passes. */
export async function claimUsername(
  value: unknown,
  heardFrom: unknown,
  humanToken: unknown,
): Promise<ActionResult> {
  const user = await requireUser();
  if (await getOwnProfile(user.id)) redirect("/dashboard");
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid username" };
  const tooLong = lengthProblem(parsed.data, user);
  if (tooLong) return { ok: false, error: tooLong, fields: { username: tooLong } };
  if (await isSlugTaken(parsed.data)) return { ok: false, error: "This username is taken" };
  const h = await headers();
  if (!(await isHuman(humanToken, "onboarding", h.get("cf-connecting-ip"))))
    return { ok: false, error: HUMAN_CHECK_FAILED };
  await auth().api.updateUser({ headers: h, body: { username: parsed.data } });
  await createProfileForUser({
    userId: user.id,
    username: parsed.data,
    // The name comes from Google or Discord, so it gets the same checks as one typed here.
    displayName: await safeDisplayName(user, parsed.data),
  });
  await saveHeardFrom(user.id, heardFrom);
  redirect("/onboarding/setup");
}
