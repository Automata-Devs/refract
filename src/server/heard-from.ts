import "server-only";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { signupSource } from "@/db/schema";
import { isHeardFrom } from "@/config/heard-from";

/** Keeps the first answer. Never throws: a sign-up must not fail over an optional question. */
export async function saveHeardFrom(userId: string, answer: unknown): Promise<void> {
  if (!isHeardFrom(answer)) return;
  try {
    await db().insert(signupSource).values({ userId, source: answer }).onConflictDoNothing();
  } catch (e) {
    console.error("heard-from: not saved", e instanceof Error ? e.message : e);
  }
}

export async function heardFromOf(userId: string): Promise<string | null> {
  const [row] = await db()
    .select({ source: signupSource.source })
    .from(signupSource)
    .where(eq(signupSource.userId, userId));
  return row?.source ?? null;
}

/** All answers so far, most common first. */
export const heardFromTotals = () =>
  db()
    .select({ source: signupSource.source, n: count() })
    .from(signupSource)
    .groupBy(signupSource.source)
    .orderBy(desc(count()), signupSource.source);
