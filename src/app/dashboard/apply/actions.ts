"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { ApplicationError, withdrawApplication } from "@/server/applications";
import { requireUser } from "@/server/session";

export async function withdraw(input: unknown): Promise<ActionResult> {
  const me = await requireUser();
  const parsed = z.object({ id: z.string().min(1).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something went wrong" };
  try {
    await withdrawApplication(me.id, parsed.data.id);
  } catch (e) {
    if (e instanceof ApplicationError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/dashboard/apply");
  return { ok: true };
}
