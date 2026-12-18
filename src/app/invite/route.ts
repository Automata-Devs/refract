import { NextResponse, type NextRequest } from "next/server";
import { usernameSchema } from "@/lib/validation/username";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_MAX_AGE,
  inviteGuessingBlocked,
  inviteIsValid,
  normalizeCode,
  recordBadInvite,
} from "@/server/invites";

/**
 * `/invite?code=RFR-XXXX-XXXX` checks an invite code and keeps it in an httpOnly cookie, then
 * sends the visitor to sign-up. The code is used up only when the account is created, so the
 * same link works for email and for Discord or Google sign-up. Invite emails link here.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const to = new URL("/signup", request.nextUrl.origin);
  const username = usernameSchema.safeParse(params.get("username") ?? "");
  if (username.success) to.searchParams.set("username", username.data);

  const code = normalizeCode(params.get("code"));
  if (!code) {
    if (params.has("code")) to.searchParams.set("invite", "invalid");
    return NextResponse.redirect(to, 303);
  }
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  if (await inviteGuessingBlocked(ip)) {
    to.searchParams.set("invite", "limited");
    return NextResponse.redirect(to, 303);
  }
  if (!(await inviteIsValid(code))) {
    await recordBadInvite(ip);
    to.searchParams.set("invite", "invalid");
    return NextResponse.redirect(to, 303);
  }
  const res = NextResponse.redirect(to, 303);
  res.cookies.set(INVITE_COOKIE, code, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE,
  });
  return res;
}
