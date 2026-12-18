import { NextResponse } from "next/server";
import { limitReached, readLinkAccess } from "@/lib/validation/link-access";
import { idSchema } from "@/lib/validation/profile";
import { completeClick } from "@/server/clicks";
import { getLinkTarget } from "@/server/profiles";

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "origin",
  "X-Robots-Tag": "noindex",
};

/**
 * Outbound redirect for profile links. It only ever redirects to a URL stored on a live link
 * (validated when saved), never to a URL taken from the request, so it can't be an open redirect.
 * Locked links and used-up limits go to /go/<id>/open instead, which asks or explains.
 */
export async function GET(req: Request, { params }: RouteContext<"/go/[id]">) {
  const id = idSchema.safeParse((await params).id);
  const target = id.success ? await getLinkTarget(id.data) : null;
  if (!target?.url) return new NextResponse("Link not found", { status: 404 });
  if (target.safety === "flagged")
    return new NextResponse("This link has been disabled for safety reasons.", { status: 410 });
  const access = target.type === "link" ? readLinkAccess(target.data) : null;
  if (access && (access.lock !== "none" || limitReached(access))) {
    return NextResponse.redirect(new URL(`/go/${id.data}/open`, req.url), {
      status: 302,
      headers: HEADERS,
    });
  }
  const url = await completeClick(req.headers, id.data!, target);
  if (!url) {
    return NextResponse.redirect(new URL(`/go/${id.data}/open`, req.url), {
      status: 302,
      headers: HEADERS,
    });
  }
  return NextResponse.redirect(url, { status: 302, headers: HEADERS });
}
