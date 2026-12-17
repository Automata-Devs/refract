import type { z } from "zod";

export type ActionResult =
  { ok: true; message?: string } | { ok: false; error: string; fields?: Record<string, string> };

export function fromZodError(error: z.ZodError): ActionResult {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  return { ok: false, error: Object.values(fields)[0] ?? "Please check the form", fields };
}
