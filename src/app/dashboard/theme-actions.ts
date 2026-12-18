"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { parseThemeFile, themeNameSchema, withoutMedia } from "@/lib/theme-file";
import { themeSchema, type Theme } from "@/lib/validation/theme";
import { collectUnusedMedia, keysIn, ownsMedia } from "@/server/media";
import { requireUser } from "@/server/session";
import * as themes from "@/server/themes";

const idSchema = z.uuid();
const MEDIA_GONE = "One of the files in this theme isn't available any more. Upload it again.";

function done(): ActionResult {
  revalidatePath("/dashboard");
  return { ok: true };
}

async function checked(userId: string, input: unknown) {
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, error: "That theme isn't valid. Refresh and try again." };
  if (!(await ownsMedia(userId, keysIn(parsed.data))))
    return { ok: false as const, error: MEDIA_GONE };
  return { ok: true as const, theme: parsed.data };
}

/** Saves the current look under a name, to reuse later. */
export async function saveThemeAs(name: unknown, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const n = themeNameSchema.safeParse(name);
  if (!n.success) return fromZodError(n.error);
  const t = await checked(user.id, input);
  if (!t.ok) return t;
  const res = await themes.addSavedTheme(user.id, n.data, t.theme);
  return res.ok ? done() : res;
}

/** Replaces a saved theme with the current look, keeping its name. */
export async function overwriteSavedTheme(id: unknown, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const t = await checked(user.id, input);
  if (!t.ok) return t;
  const ok = await themes.updateSavedTheme(user.id, idSchema.parse(id), { theme: t.theme });
  if (!ok) return { ok: false, error: "That theme no longer exists." };
  after(() => collectUnusedMedia(user.id));
  return done();
}

export async function renameSavedTheme(id: unknown, name: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const n = themeNameSchema.safeParse(name);
  if (!n.success) return fromZodError(n.error);
  await themes.updateSavedTheme(user.id, idSchema.parse(id), { name: n.data });
  return done();
}

export async function duplicateSavedTheme(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const res = await themes.duplicateSavedTheme(user.id, idSchema.parse(id));
  return res.ok ? done() : res;
}

export async function deleteSavedTheme(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  await themes.deleteSavedTheme(user.id, idSchema.parse(id));
  after(() => collectUnusedMedia(user.id));
  return done();
}

export type ImportResult =
  { ok: true; name: string; theme: Theme; removed: number } | { ok: false; error: string };

/**
 * Reads an exported theme file. Nothing is saved: the theme becomes the editor's draft. Files
 * from another account can't be used here, so those slots fall back to the defaults.
 */
export async function importTheme(text: unknown): Promise<ImportResult> {
  const user = await requireUser();
  if (typeof text !== "string") return { ok: false, error: "Choose a theme file." };
  const parsed = parseThemeFile(text);
  if (!parsed.ok) return parsed;
  const keys = keysIn(parsed.theme);
  const owned = new Set<string>();
  for (const k of keys) if (await ownsMedia(user.id, [k])) owned.add(k);
  const { theme, removed } = withoutMedia(parsed.theme, (k) => owned.has(k));
  return { ok: true, name: parsed.name, theme, removed };
}
