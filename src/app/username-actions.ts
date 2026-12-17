"use server";

import { usernameSchema } from "@/lib/validation/username";
import { isSlugTaken } from "@/server/profiles";

/** Live availability check for the sign-up and onboarding forms. Usernames are public anyway. */
export async function checkUsername(value: unknown): Promise<{ ok: boolean; message: string }> {
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid username" };
  if (await isSlugTaken(parsed.data)) return { ok: false, message: "This username is taken" };
  return { ok: true, message: "Available" };
}
