import "server-only";
import { cookies } from "next/headers";
import { getOwnProfile } from "./profiles";

/*
 * Which of their pages a signed-in user is editing. Only a preference for what the dashboard
 * shows: every write names its page explicitly and is checked against the owner, so a stale or
 * forged cookie can at most show another of the user's own pages.
 */
export const PAGE_COOKIE = "refract_page";

export async function getCurrentProfile(userId: string) {
  const preferred = (await cookies()).get(PAGE_COOKIE)?.value;
  return getOwnProfile(userId, preferred);
}

export async function setCurrentPage(profileId: string) {
  (await cookies()).set(PAGE_COOKIE, profileId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
