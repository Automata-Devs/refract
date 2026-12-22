import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = /^\/(dashboard(\/|$)|onboarding(\/|$)|admin(\/|$))/;

/** The site's own address; other addresses (workers.dev, www.) forward to it. */
const canonical = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
  } catch {
    return null;
  }
})();

export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  // Old and alternative addresses move to the real one, keeping the path. APIs are left alone
  // so webhooks and Discord keep working at the address they were given.
  if (
    canonical &&
    canonical.hostname !== "localhost" &&
    host &&
    host !== canonical.host &&
    !request.nextUrl.pathname.startsWith("/api/")
  ) {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, canonical);
    return NextResponse.redirect(url, 301);
  }
  // Optimistic redirect for signed-out visitors. Real authorization happens on the server.
  if (PROTECTED.test(request.nextUrl.pathname) && !getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

// Everything but Next's own files and static assets.
export const config = {
  matcher: ["/((?!_next/|favicon.ico|icon.svg|og.jpg|robots.txt|sitemap.xml|manifest).*)"],
};
