"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { limitReached, readLinkAccess } from "@/lib/validation/link-access";
import { idSchema } from "@/lib/validation/profile";
import { completeClick } from "@/server/clicks";
import { unlockAttemptAllowed, verifyLinkPassword } from "@/server/link-access";
import { getLinkTarget } from "@/server/profiles";

export type UnlockState = { error?: string } | null;

/** Opens a locked link: checks the password (rate limited) or the age confirmation, then goes. */
export async function unlockLink(_prev: UnlockState, form: FormData): Promise<UnlockState> {
  const id = idSchema.safeParse(form.get("id"));
  const target = id.success ? await getLinkTarget(id.data) : null;
  if (!target?.url || target.safety === "flagged") return { error: "This link isn't available." };
  const access = readLinkAccess(target.type === "link" ? target.data : null);
  if (limitReached(access)) return { error: "This link has reached its limit." };

  const h = new Headers(await headers());
  if (access.lock === "password") {
    const ip = h.get("cf-connecting-ip") ?? "local";
    if (!(await unlockAttemptAllowed(ip, id.data!))) {
      return { error: "Too many tries. Wait a few minutes and try again." };
    }
    const password = String(form.get("password") ?? "");
    if (!password || !(await verifyLinkPassword(target.data, password))) {
      return { error: "That password isn't right." };
    }
  } else if (access.lock === "age" && form.get("confirm") !== "yes") {
    return { error: "Confirm that you're 18 or older to continue." };
  }

  const url = await completeClick(h, id.data!, target);
  if (!url) return { error: "This link has reached its limit." };
  redirect(url);
}
