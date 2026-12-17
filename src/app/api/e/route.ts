import { after } from "next/server";
import { z } from "zod";
import { recordEvent } from "@/server/analytics";
import { getLiveProfileOwner } from "@/server/profiles";

const body = z.object({ p: z.uuid(), r: z.string().max(2048).optional() });

/**
 * Page-view beacon, sent by the public page after it loads. Using a beacon instead of counting
 * server renders skips link prefetchers, crawlers that don't run scripts and cached responses.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 4096) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });
  const { p: profileId, r: referrer } = parsed.data;
  after(async () => {
    const ownerId = await getLiveProfileOwner(profileId);
    if (!ownerId) return;
    await recordEvent({ type: "view", headers: req.headers, profileId, ownerId, referrer });
  });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
