import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

/** Session for the current request, deduplicated across a single render. */
export const getSession = cache(async () => auth().api.getSession({ headers: await headers() }));

/** Every protected page and action calls this; the proxy's cookie check is only a fast path. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.banned) redirect("/login?error=suspended");
  return session.user;
}
