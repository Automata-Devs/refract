"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { usernameSchema } from "@/lib/validation/username";
import { auth } from "@/server/auth";
import { createProfileForUser, getOwnProfile, isSlugTaken } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { lengthProblem } from "@/server/usernames";

/** For OAuth sign-ups, which arrive without a username. */
export async function claimUsername(value: unknown): Promise<ActionResult> {
  const user = await requireUser();
  if (await getOwnProfile(user.id)) redirect("/dashboard");
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid username" };
  const tooLong = lengthProblem(parsed.data, user);
  if (tooLong) return { ok: false, error: tooLong, fields: { username: tooLong } };
  if (await isSlugTaken(parsed.data)) return { ok: false, error: "This username is taken" };
  await auth().api.updateUser({ headers: await headers(), body: { username: parsed.data } });
  await createProfileForUser({
    userId: user.id,
    username: parsed.data,
    displayName: user.name || parsed.data,
  });
  redirect("/dashboard");
}
