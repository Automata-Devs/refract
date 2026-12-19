"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { judgeLater } from "@/server/ai-judge";
import { submitAppeal } from "@/server/appeals";
import { acknowledge as ack, EnforcementError, pendingNotice } from "@/server/enforcement";
import { getSession } from "@/server/session";

/*
 * The moderation notice and appeal form. These use the session directly, not requireUser: they
 * have to work for someone who is banned or hasn't read their notice yet.
 */

async function me() {
  const session = await getSession();
  if (!session) throw new Error("Not signed in");
  return session.user;
}

const clean = (s: string) =>
  s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "");

export async function acknowledge(
  input: unknown,
): Promise<ActionResult & { next?: "dashboard" | "notice" }> {
  const u = await me();
  const parsed = z
    .object({ id: z.uuid(), agree: z.literal(true, { message: "Tick the box to continue" }) })
    .safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    await ack(u.id, parsed.data.id);
  } catch (e) {
    if (e instanceof EnforcementError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/moderation");
  return { ok: true, next: (await pendingNotice(u.id)) ? "notice" : "dashboard" };
}

const appealSchema = z.object({
  id: z.uuid(),
  body: z
    .string()
    .transform(clean)
    .pipe(
      z
        .string()
        .trim()
        .min(50, "Explain in at least 50 characters what you think we got wrong")
        .max(3000, "Please keep it under 3,000 characters"),
    ),
  truthful: z.literal(true, { message: "Confirm this to send your appeal" }),
});

export async function appeal(input: unknown): Promise<ActionResult> {
  const u = await me();
  const parsed = appealSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    judgeLater("appeal", await submitAppeal(u.id, parsed.data.id, parsed.data.body));
  } catch (e) {
    if (e instanceof EnforcementError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/moderation");
  return { ok: true };
}
