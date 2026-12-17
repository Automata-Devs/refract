import { NextResponse } from "next/server";
import { safeContinueUrl } from "@/lib/email-link";

/**
 * Landing point for links in emails sent through Firebase (its "custom action URL"). Firebase
 * appends our own verify/reset URL as `continueUrl`; we forward there and nowhere else. Firebase's
 * one-time code is ignored: our signed token in the continue URL is what proves the link.
 */
export function GET(req: Request) {
  const url = new URL(req.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? url.origin;
  const target = safeContinueUrl(url.searchParams.get("continueUrl"), appUrl);
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (!target) return NextResponse.redirect(new URL("/login?error=link", appUrl), { headers });
  return NextResponse.redirect(target, { headers });
}
