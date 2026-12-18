import { usernameSchema } from "@/lib/validation/username";
import { getPublicProfileId } from "@/server/profiles";
import { getShareImage } from "@/server/share-image";

/**
 * The page's social preview card. Pages without one yet (never opened in the editor since cards
 * were introduced) get the generic Refract card.
 */
export async function GET(req: Request, ctx: RouteContext<"/[username]/share.jpg">) {
  const slug = usernameSchema.safeParse(decodeURIComponent((await ctx.params).username));
  const id = slug.success ? await getPublicProfileId(slug.data) : null;
  if (!id) return new Response("Not found", { status: 404 });
  const body = await getShareImage(id);
  if (!body) return Response.redirect(new URL("/og.jpg", req.url), 302);
  return new Response(body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(body.byteLength),
      // Links carry ?v=<hash>, so a changed card has a new URL; the bare URL refreshes daily.
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
