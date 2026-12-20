"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { usernameSchema } from "@/lib/validation/username";
import { audit } from "@/server/audit";
import { setUsername } from "@/server/fixes";
import { getOwnProfile, isSlugTaken } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { deleteShareImage } from "@/server/share-image";
import { lengthProblem, RENAME_ACTION, RENAME_LIMIT, renameStatus } from "@/server/usernames";

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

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
  // Limited so a name can't be churned or squatted: see RENAME_LIMIT.
  const status = await renameStatus(user.id);
  if (status.nextAt)
    return {
      ok: false,
      error:
        status.left === 0
          ? `You've used your ${RENAME_LIMIT.perWindow} username changes for now. You can change it again on ${when.format(status.nextAt)}.`
          : `You changed your username recently. You can change it again on ${when.format(status.nextAt)}.`,
    };
  const page = await getOwnProfile(user.id);
  await setUsername(user.id, current, next);
  await audit(
    user.id,
    RENAME_ACTION,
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
