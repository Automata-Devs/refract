import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";
import { getSession } from "@/server/session";

/**
 * Tells the prebuilt pages whether to offer "Log in" or "Dashboard". Most visitors have no
 * session cookie, so they get their answer without a database query.
 */
export async function GET(request: NextRequest) {
  const signedIn = !!getSessionCookie(request) && !!(await getSession());
  return Response.json({ signedIn }, { headers: { "Cache-Control": "private, no-store" } });
}
