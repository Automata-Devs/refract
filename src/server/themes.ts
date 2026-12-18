import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { savedTheme } from "@/db/schema";
import { SAVED_THEMES_MAX } from "@/lib/theme-file";
import { readTheme, type Theme } from "@/lib/validation/theme";

export type SavedTheme = { id: string; name: string; theme: Theme; updatedAt: Date };

export async function listSavedThemes(userId: string): Promise<SavedTheme[]> {
  const rows = await db()
    .select()
    .from(savedTheme)
    .where(eq(savedTheme.userId, userId))
    .orderBy(desc(savedTheme.updatedAt));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    theme: readTheme(r.theme),
    updatedAt: r.updatedAt,
  }));
}

const full = {
  ok: false as const,
  error: `You can keep up to ${SAVED_THEMES_MAX} themes. Delete one first.`,
};

export async function addSavedTheme(userId: string, name: string, theme: Theme) {
  const [{ n }] = await db()
    .select({ n: count() })
    .from(savedTheme)
    .where(eq(savedTheme.userId, userId));
  if (n >= SAVED_THEMES_MAX) return full;
  const [row] = await db()
    .insert(savedTheme)
    .values({ userId, name, theme })
    .returning({ id: savedTheme.id });
  return { ok: true as const, id: row.id };
}

const mine = (userId: string, id: string) =>
  and(eq(savedTheme.id, id), eq(savedTheme.userId, userId));

export async function getSavedTheme(userId: string, id: string) {
  const [row] = await db().select().from(savedTheme).where(mine(userId, id));
  return row ? { ...row, theme: readTheme(row.theme) } : null;
}

export async function updateSavedTheme(
  userId: string,
  id: string,
  patch: { name?: string; theme?: Theme },
) {
  const rows = await db()
    .update(savedTheme)
    .set({ ...patch, updatedAt: new Date() })
    .where(mine(userId, id))
    .returning({ id: savedTheme.id });
  return rows.length > 0;
}

export async function deleteSavedTheme(userId: string, id: string) {
  await db().delete(savedTheme).where(mine(userId, id));
}

export async function duplicateSavedTheme(userId: string, id: string) {
  const row = await getSavedTheme(userId, id);
  if (!row) return { ok: false as const, error: "That theme no longer exists." };
  const name = `${row.name.slice(0, 35)} copy`;
  return addSavedTheme(userId, name, row.theme);
}
