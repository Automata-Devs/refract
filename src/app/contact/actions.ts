"use server";

import { headers } from "next/headers";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { reportSchema } from "@/lib/validation/report";
import { judgeLater } from "@/server/ai-judge";
import { HUMAN_CHECK_FAILED, HUMAN_CHECK_NEEDED } from "@/lib/human-check";
import { getSession } from "@/server/session";
import { isHuman } from "@/server/turnstile";
import { createReport, reportAllowed } from "@/server/moderation";

export async function sendReport(input: unknown, humanToken: unknown = ""): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  // Members have been checked when they signed up; anyone else shows they're human here.
  if (!(await getSession()) && !(await isHuman(humanToken, "contact", ip))) {
    return {
      ok: false,
      error: HUMAN_CHECK_FAILED,
      fields: humanToken ? { form: HUMAN_CHECK_FAILED } : { [HUMAN_CHECK_NEEDED]: "" },
    };
  }
  if (!(await reportAllowed(ip))) {
    return { ok: false, error: "You've sent several reports today. Please try again tomorrow." };
  }
  const id = await createReport(parsed.data);
  judgeLater("report", id);
  return { ok: true, message: id.slice(0, 8).toUpperCase() };
}
