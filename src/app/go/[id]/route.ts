import { NextResponse } from "next/server";
import { idSchema } from "@/lib/validation/profile";
import { getLinkTarget } from "@/server/profiles";

/**
 * Outbound redirect for profile links. It only ever redirects to a URL stored on a live link
 * (validated when saved), never to a URL taken from the request, so it can't be an open redirect.
 * Click analytics hook in here.
 */
export async function GET(_req: Request, { params }: RouteContext<"/go/[id]">) {
  const id = idSchema.safeParse((await params).id);
  const target = id.success ? await getLinkTarget(id.data) : null;
  if (!target?.url) return new NextResponse("Link not found", { status: 404 });
  if (target.safety === "flagged")
    return new NextResponse("This link has been disabled for safety reasons.", { status: 410 });
  return NextResponse.redirect(target.url, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "origin",
      "X-Robots-Tag": "noindex",
    },
  });
}
