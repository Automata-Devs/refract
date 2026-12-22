import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { devPolicy, isPrebuilt, noncePolicy, prebuiltFallback } from "@/lib/csp";

/** Files people uploaded: their routes set a stricter policy (sandbox). */
const OWN_POLICY = /^\/(media|admin\/applications\/file)\//;

const PROTECTED = /^\/(dashboard(\/|$)|onboarding(\/|$)|admin(\/|$))/;

/** The site's own address; other addresses (workers.dev, www.) forward to it. */
const canonical = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
  } catch {
    return null;
  }
})();

export async function proxy(request: NextRequest) {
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
  return withPolicy(request);
}

/** Next.js reads the nonce from the request's policy and puts it on the scripts it writes. */
async function withPolicy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (OWN_POLICY.test(path)) return NextResponse.next();
  const csp =
    process.env.NODE_ENV === "development"
      ? devPolicy()
      : isPrebuilt(path)
        ? prebuiltFallback()
        : await noncePolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

// Everything but Next's own files and static assets.
export const config = {
  matcher: ["/((?!_next/|favicon.ico|icon.svg|og.jpg|robots.txt|sitemap.xml|manifest).*)"],
};
