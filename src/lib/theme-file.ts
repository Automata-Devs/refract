import { z } from "zod";
import { themeSchema, type Theme } from "./validation/theme";

export const THEME_FILE_FORMAT = "refract.theme";
/** A theme is well under 2 KB; anything far bigger isn't one. */
export const THEME_FILE_MAX = 16_000;
export const SAVED_THEMES_MAX = 24;

export const themeNameSchema = z
  .string()
  .trim()
  .min(1, "Give the theme a name")
  .max(40, "Keep the name under 40 characters");

/** What "Export" downloads. Media keys are included: they only work in the same account. */
export function themeFile(name: string, theme: Theme) {
  return { format: THEME_FILE_FORMAT, version: 1, name, theme };
}

export function themeFileName(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `refract-theme-${slug || "custom"}.json`;
}

const fileSchema = z.object({
  format: z.literal(THEME_FILE_FORMAT),
  name: z.string().catch(""),
  theme: z.unknown(),
});

/** Reads an exported file, or a bare theme object pasted on its own. */
export function parseThemeFile(
  text: string,
): { ok: true; name: string; theme: Theme } | { ok: false; error: string } {
  if (text.length > THEME_FILE_MAX)
    return { ok: false, error: "That file is too big to be a theme." };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "That isn't a theme file. Export one from Refract first." };
  }
  const file = fileSchema.safeParse(json);
  const raw = file.success ? file.data.theme : json;
  const theme = themeSchema.safeParse(raw);
  if (!theme.success || typeof raw !== "object" || raw === null || !("accent" in raw)) {
    return { ok: false, error: "That file doesn't contain a Refract theme." };
  }
  const name = themeNameSchema.safeParse(file.success ? file.data.name : "");
  return { ok: true, name: name.success ? name.data : "Imported theme", theme: theme.data };
}

/** Drops uploaded files the predicate rejects, falling back to the defaults for each slot. */
export function withoutMedia(theme: Theme, keep: (key: string) => boolean) {
  let removed = 0;
  const next = { ...theme };
  if (next.background.type === "media" && !keep(next.background.key)) {
    next.background = { type: "scene", scene: "aurora" };
    removed++;
  }
  if (next.banner && !keep(next.banner.key)) {
    next.banner = null;
    removed++;
  }
  if (next.music && !keep(next.music.key)) {
    next.music = null;
    removed++;
  }
  return { theme: next, removed };
}
