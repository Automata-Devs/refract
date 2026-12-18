import { NextResponse } from "next/server";
import { idSchema } from "@/lib/validation/profile";
import { getPresenceSettings } from "@/server/profiles";
import { getPresence } from "@/server/presence";

/** Live Discord status and now playing for a published profile. Polled by the page. */
export async function GET(_req: Request, { params }: RouteContext<"/api/presence/[id]">) {
  const id = idSchema.safeParse((await params).id);
  const settings = id.success ? await getPresenceSettings(id.data) : null;
  if (!settings) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const presence = await getPresence(id.data!, settings);
  return NextResponse.json(presence, {
    headers: { "Cache-Control": "public, max-age=15, s-maxage=20", "X-Robots-Tag": "noindex" },
  });
}
