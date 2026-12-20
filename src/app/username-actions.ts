"use server";

import { usernameSchema } from "@/lib/validation/username";
import { isSlugTaken } from "@/server/profiles";
import { getSession } from "@/server/session";
import { lengthProblem } from "@/server/usernames";

/** Live availability check for the sign-up and onboarding forms. Usernames are public anyway. */
export async function checkUsername(value: unknown): Promise<{ ok: boolean; message: string }> {
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid username" };
  // Signed in (renaming, a new page): their plan's limit. Signing up: a new account's.
  const session = await getSession().catch(() => null);
  const tooLong = lengthProblem(parsed.data, session?.user);
  if (tooLong) return { ok: false, message: tooLong };
  if (await isSlugTaken(parsed.data)) return { ok: false, message: "This username is taken" };
  return { ok: true, message: "Available" };
}
