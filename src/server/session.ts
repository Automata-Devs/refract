import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { isStaff } from "@/lib/roles";
import { auth } from "./auth";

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
  if (session.user.banned) redirect("/login?error=suspended");
  return session.user;
}

/** Admin-only pages and actions. Non-admins get a plain 404 so the area isn't advertised. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!isStaff(user.role)) notFound();
  return user;
}
