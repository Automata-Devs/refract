import { bannedNow } from "@/server/bans";
import { NextResponse } from "next/server";
import { APPLICATION_KINDS, type ApplicationKind } from "@/lib/validation/applications";
import { recentActions } from "@/server/audit";
import { submitApplication } from "@/server/applications";
import { getSession } from "@/server/session";

const fail = (error: string, status = 400, fields?: Record<string, string>) =>
  NextResponse.json({ error, fields }, { status });

/**
 * Submits an application. A route handler rather than a server action because organization
 * documents can be larger than a server action body allows. Fields arrive as JSON in `answers`;
 * documents as `files`.
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return fail("Forbidden", 403);
  const session = await getSession();
  if (!session) return fail("Sign in first", 401);
  if (bannedNow(session.user)) return fail("Forbidden", 403);
  if ((await recentActions(session.user.id, "application.submit", 86_400_000)) >= 5)
    return fail("You've sent a lot of applications today. Try again tomorrow.", 429);

  const form = await req.formData().catch(() => null);
  const kind = form?.get("kind");
  if (!APPLICATION_KINDS.includes(kind as ApplicationKind)) return fail("Unknown application");
  let answers: unknown;
  try {
    answers = JSON.parse(String(form?.get("answers") ?? "{}"));
  } catch {
    return fail("Please check the form");
  }
  const files = (form?.getAll("files") ?? []).filter(
    (f): f is File => f instanceof File && f.size > 0,
  );
  const res = await submitApplication(session.user.id, kind as ApplicationKind, answers, files);
  if (!res.ok) return fail(res.error, 400, res.fields);
  return NextResponse.json({ id: res.id });
}
