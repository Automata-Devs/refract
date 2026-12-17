import { exportUserData } from "@/server/export";
import { getSession } from "@/server/session";

/** Download of everything we hold about the signed-in user. */
export async function GET() {
  const session = await getSession();
  if (!session) return new Response("Sign in first", { status: 401 });
  const data = await exportUserData(session.user.id);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="refract-data-${day}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
