import { NextResponse } from "next/server";
import { COMMANDS } from "@/lib/discord";

/**
 * The slash commands, as Discord's API takes them. The always-on bot (bot/) reads this and
 * registers them, so the list lives in one place. Public: it's the same list Discord shows.
 */
export function GET() {
  return NextResponse.json(COMMANDS, { headers: { "Cache-Control": "no-store" } });
}
