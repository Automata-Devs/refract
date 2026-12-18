import { NextResponse } from "next/server";
import { SHORT_CODE } from "@/lib/validation/link-access";
import { blockIdForCode } from "@/server/link-access";

/** Short links: <site>/s/<code> resolves to the link's normal /go redirect, with its rules. */
export async function GET(req: Request, { params }: RouteContext<"/s/[code]">) {
  const code = decodeURIComponent((await params).code).toLowerCase();
  const id = SHORT_CODE.test(code) ? await blockIdForCode(code) : null;
  if (!id) return new NextResponse("Short link not found", { status: 404 });
  return NextResponse.redirect(new URL(`/go/${id}`, req.url), {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
