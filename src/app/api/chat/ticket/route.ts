import { bannedNow } from "@/server/bans";
import { NextResponse } from "next/server";
import { chatTicket, realtimeAvailable } from "@/server/realtime";
import { getSession } from "@/server/session";

/** A 60-second ticket for opening the live chat socket (see worker/index.ts). */
export async function GET() {
  const session = await getSession();
  if (!session || bannedNow(session.user))
    return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const headers = { "Cache-Control": "no-store" };
  if (!(await realtimeAvailable())) return NextResponse.json({ live: false }, { headers });
  return NextResponse.json({ live: true, ticket: await chatTicket(session.user.id) }, { headers });
}
