import { MEDIA_TYPES, mediaFormat } from "@/lib/media";
import { getMedia } from "@/server/media";

/**
 * Serves user media. Keys are random and content never changes, so it's cached forever.
 * Supports single byte ranges, which Safari needs to play audio and video at all.
 */
export async function GET(req: Request, ctx: RouteContext<"/media/[key]">) {
  const { key } = await ctx.params;
  const body = await getMedia(key);
  if (!body) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": MEDIA_TYPES[mediaFormat(key)],
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  const size = body.byteLength;
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || (!range[1] && !range[2])) {
    return new Response(body, { headers: { ...headers, "Content-Length": String(size) } });
  }
  // "bytes=a-b", "bytes=a-" or a suffix "bytes=-n".
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${size}` },
    });
  }
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
    },
  });
}
