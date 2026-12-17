import { after, NextResponse } from "next/server";
import { idSchema } from "@/lib/validation/profile";
import { recordEvent } from "@/server/analytics";
import { getLinkTarget } from "@/server/profiles";

/**
 * Outbound redirect for profile links. It only ever redirects to a URL stored on a live link
 * (validated when saved), never to a URL taken from the request, so it can't be an open redirect.
 * Clicks are recorded after the response is sent, so analytics never slows the redirect.
 */
export async function GET(req: Request, { params }: RouteContext<"/go/[id]">) {
  const id = idSchema.safeParse((await params).id);
  const target = id.success ? await getLinkTarget(id.data) : null;
  if (!target?.url) return new NextResponse("Link not found", { status: 404 });
  if (target.safety === "flagged")
    return new NextResponse("This link has been disabled for safety reasons.", { status: 410 });
  const { profileId, ownerId } = target;
  after(() =>
    recordEvent({
      type: "click",
      headers: req.headers,
      profileId,
      ownerId,
      blockId: id.data!,
    }).catch((error) => console.error("click not recorded", error)),
  );
  return NextResponse.redirect(target.url, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "origin",
      "X-Robots-Tag": "noindex",
    },
  });
}
