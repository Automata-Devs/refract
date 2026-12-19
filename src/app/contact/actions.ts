"use server";

import { headers } from "next/headers";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { reportSchema } from "@/lib/validation/report";
import { judgeLater } from "@/server/ai-judge";
import { createReport, reportAllowed } from "@/server/moderation";

export async function sendReport(input: unknown): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  if (!(await reportAllowed(ip))) {
    return { ok: false, error: "You've sent several reports today. Please try again tomorrow." };
  }
  const id = await createReport(parsed.data);
  judgeLater("report", id);
  return { ok: true, message: id.slice(0, 8).toUpperCase() };
}
