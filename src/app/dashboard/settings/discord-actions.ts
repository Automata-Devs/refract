"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { linkedDiscordId, setShowDiscord } from "@/server/discord";
import { requireUser } from "@/server/session";

/** Shows or hides the linked Discord on every page of the account. */
export async function saveShowDiscord(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const show = z.boolean().safeParse(input);
  if (!show.success) return { ok: false, error: "Something went wrong. Try again." };
  if (show.data && !(await linkedDiscordId(user.id)))
    return { ok: false, error: "Link your Discord account first." };
  await setShowDiscord(user.id, show.data);
  revalidatePath("/dashboard/settings");
  return { ok: true };
}
