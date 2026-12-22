"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { usernameSchema } from "@/lib/validation/username";
import {
  checkPagePassword,
  getPageLock,
  lockCookie,
  pageAttemptAllowed,
  UNLOCK_DAYS,
  unlockToken,
} from "@/server/page-lock";
import { getPublicProfileId } from "@/server/profiles";

export type PageUnlockState = { error?: string } | null;

/** Opens a password-locked page: checks the password (rate limited) and sets the cookie. */
export async function unlockPage(_prev: PageUnlockState, form: FormData): Promise<PageUnlockState> {
  const slug = usernameSchema.safeParse(form.get("slug"));
  const id = slug.success ? await getPublicProfileId(slug.data) : null;
  const lock = id ? await getPageLock(id) : null;
  if (!id || !lock) redirect(slug.success ? `/${slug.data}` : "/");

  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  if (!(await pageAttemptAllowed(ip, id))) {
    return { error: "Too many tries. Wait a few minutes and try again." };
  }
  const password = String(form.get("password") ?? "");
  if (!password || !(await checkPagePassword(lock, password))) {
    return { error: "That password isn't right." };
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
