"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { usernameSchema } from "@/lib/validation/username";
import { audit, recentActions } from "@/server/audit";
import { setUsername } from "@/server/fixes";
import { getOwnProfile, isSlugTaken } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { deleteShareImage } from "@/server/share-image";
import { lengthProblem } from "@/server/usernames";

const DAY = 24 * 60 * 60 * 1000;
/** Renames a person can make in RENAME_WINDOW, so a name can't be churned or squatted. */
const RENAMES_ALLOWED = 3;
const RENAME_WINDOW = 30 * DAY;

/** Changes the account's username and moves the username page with it. */
export async function changeUsername(value: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message ?? "Invalid username";
    return { ok: false, error, fields: { username: error } };
  }
  const next = parsed.data;
  const current = user.username ?? null;
  if (current === next) return { ok: false, error: "That is already your username" };
  const tooLong = lengthProblem(next, user);
  if (tooLong) return { ok: false, error: tooLong, fields: { username: tooLong } };
  if (await isSlugTaken(next)) {
    const error = "This username is taken";
    return { ok: false, error, fields: { username: error } };
  }
  if ((await recentActions(user.id, "account.rename_username", RENAME_WINDOW)) >= RENAMES_ALLOWED)
    return {
      ok: false,
      error: `You can change your username ${RENAMES_ALLOWED} times in 30 days. Try again later.`,
    };
  const page = await getOwnProfile(user.id);
  await setUsername(user.id, current, next);
  await audit(
    user.id,
    "account.rename_username",
    { type: "user", id: user.id },
    {
      from: current,
      to: next,
    },
  );
  // The share card shows the address, so it is drawn again on the next visit.
  if (page) await deleteShareImage(page.id).catch(() => undefined);
  if (current) revalidatePath(`/${current}`);
  revalidatePath(`/${next}`);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
