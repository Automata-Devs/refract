import { isAdmin } from "@/lib/roles";
import { applicationFile } from "@/server/applications";
import { getSession } from "@/server/session";

/**
 * An organization's uploaded document, for admins only. Always downloaded rather than shown,
 * sandboxed, and never cached anywhere shared.
 */
export async function GET(_req: Request, ctx: RouteContext<"/admin/applications/file/[key]">) {
  const session = await getSession();
  if (!session || !isAdmin(session.user.role)) return new Response("Not found", { status: 404 });
  const { key } = await ctx.params;
  const file = await applicationFile(key);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": file.meta.type,
      "Content-Disposition": `attachment; filename="${file.meta.name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
