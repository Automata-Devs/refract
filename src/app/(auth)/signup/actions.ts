"use server";

import { headers } from "next/headers";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { waitlistSchema } from "@/lib/validation/waitlist";
import { HUMAN_CHECK_FAILED } from "@/lib/human-check";
import { isHuman } from "@/server/turnstile";
import { joinWaitlist, waitlistJoinAllowed } from "@/server/invites";

export async function joinWaitlistAction(
  input: unknown,
  humanToken: unknown,
): Promise<ActionResult> {
  const parsed = waitlistSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  if (!(await isHuman(humanToken, "waitlist", ip === "local" ? null : ip))) {
    return { ok: false, error: HUMAN_CHECK_FAILED };
  }
  if (!(await waitlistJoinAllowed(ip))) {
    return { ok: false, error: "Too many sign-ups from this network today. Try again tomorrow." };
  }
  await joinWaitlist(parsed.data);
  // Same answer whether or not they were already on it, so the list can't be probed.
  return { ok: true };
}
