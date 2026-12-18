import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { isAdmin, isModerator, isStaff } from "@/lib/roles";
import { auth } from "./auth";
import { bannedNow } from "./bans";
import { pendingNotice, syncBan } from "./enforcement";

/** Session for the current request, deduplicated across a single render. */
export const getSession = cache(async () => {
  // Read headers before touching auth/env so Next.js treats every caller as request-time only.
  const requestHeaders = await headers();
  return auth().api.getSession({ headers: requestHeaders });
});

/** Every protected page and action calls this; the proxy's cookie check is only a fast path. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  const u = session.user;
  // A timed ban that has run out: clear the flag (the notice still waits for "I understand").
  if (u.banned && !bannedNow(u)) await syncBan(u.id);
  // Bans and unread warnings come first, Roblox-style: the notice says why and offers an appeal.
  if (bannedNow(u) || (await pendingNotice(u.id))) redirect("/moderation");
  return u;
}

/**
 * The admin console: owner, admins and moderators. Everyone else gets a plain 404 so the area
 * isn't advertised.
 */
export async function requireStaff() {
  const user = await requireUser();
  if (!isStaff(user.role)) notFound();
  return user;
}

/** Moderation tools (accounts, pages, links, media): moderators and admins, not support. */
export async function requireModerator() {
  const user = await requireUser();
  if (!isModerator(user.role)) notFound();
  return user;
}

/** Admin powers (roles, badges, deleting accounts, the audit log): owner and admins only. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user.role)) notFound();
  return user;
}
