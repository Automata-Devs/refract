import { NextResponse } from "next/server";
import { verifyCron } from "@/lib/cron";
import { env } from "@/lib/env";
import { scanDue } from "@/server/link-scan";

/** The hourly link scan, started by the worker's schedule (worker/index.ts) and nobody else. */
export async function POST(req: Request) {
  if (!(await verifyCron(env().BETTER_AUTH_SECRET, req.headers.get("x-refract-cron"))))
    return new NextResponse("Not found", { status: 404 });
  return NextResponse.json(await scanDue(), { headers: { "Cache-Control": "no-store" } });
}
