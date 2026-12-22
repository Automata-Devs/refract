"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { HUMAN_CHECK_FAILED } from "@/lib/human-check";
import { usernameSchema } from "@/lib/validation/username";
import {
  checkPagePassword,
  getPageLock,
  lockCookie,
  UNLOCK_DAYS,
  unlockToken,
} from "@/server/page-lock";
import { passwordTry } from "@/server/link-access";
import { isHuman } from "@/server/turnstile";
import { getPublicProfileId } from "@/server/profiles";

export type PageUnlockState = { error?: string; check?: boolean; tries?: number } | null;

/** Opens a password-locked page: checks the password (rate limited) and sets the cookie. */
export async function unlockPage(prev: PageUnlockState, form: FormData): Promise<PageUnlockState> {
  const tries = (prev?.tries ?? 0) + 1;
  const slug = usernameSchema.safeParse(form.get("slug"));
  const id = slug.success ? await getPublicProfileId(slug.data) : null;
  const lock = id ? await getPageLock(id) : null;
  if (!id || !lock) redirect(slug.success ? `/${slug.data}` : "/");

  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const attempt = await passwordTry("unlock-page", ip, id, () =>
    isHuman(form.get("human"), "unlock", ip),
  );
  if (!attempt.ok)
    return attempt.reason === "check"
      ? { error: HUMAN_CHECK_FAILED, check: true, tries }
      : { error: "Too many tries. Wait a few minutes and try again." };
  const password = String(form.get("password") ?? "");
  if (!password || !(await checkPagePassword(lock, password))) {
    return { error: "That password isn't right.", check: attempt.askNext, tries };
  }
  (await cookies()).set(lockCookie(id), await unlockToken(id, lock), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: UNLOCK_DAYS * 24 * 60 * 60,
  });
  redirect(`/${slug.data}`);
}
