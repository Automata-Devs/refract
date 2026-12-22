import "server-only";
import { and, avg, count, desc, eq, ilike, isNull, ne, not, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { siteRating, user } from "@/db/schema";
import { RATINGS_TO_SHOW, type MyRating, type SiteScore } from "@/lib/validation/rating";
import { kv } from "./kv";

const CACHE_KEY = "site-score";
const CACHE_S = 10 * 60;

/** Whose stars count in public: members, so not the team rating itself, and nobody banned. */
const counted = and(isNull(user.role), or(isNull(user.banned), not(user.banned)));

/** Someone's own rating; null when they haven't given one, undefined when it can't be read. */
export async function myRating(userId: string): Promise<MyRating | null | undefined> {
  try {
    const [row] = await db()
      .select({ stars: siteRating.stars, comment: siteRating.comment })
      .from(siteRating)
      .where(eq(siteRating.userId, userId));
    return row ?? null;
  } catch (e) {
    // The dashboard mustn't go down over this, for example before the table exists.
    console.error("ratings: not read", e instanceof Error ? e.message : e);
    return undefined;
  }
}

/** The homepage keeps showing the old average for a moment otherwise. */
const forget = async () => {
  await (await kv("CACHE")).delete(CACHE_KEY).catch(() => undefined);
};

export async function saveRating(userId: string, rating: MyRating) {
  await db()
    .insert(siteRating)
    .values({ userId, ...rating })
    .onConflictDoUpdate({
      target: siteRating.userId,
      set: { ...rating, updatedAt: new Date() },
    });
  await forget();
}

export async function removeRating(userId: string) {
  await db().delete(siteRating).where(eq(siteRating.userId, userId));
  await forget();
}

/** The average for the homepage, or null while too few members have rated. */
export async function siteScore(): Promise<SiteScore | null> {
  const store = await kv("CACHE");
  const known = await store.get(CACHE_KEY, "text");
  if (known) return JSON.parse(known) as SiteScore | null;
  const [row] = await db()
    .select({ average: avg(siteRating.stars).mapWith(Number), count: count() })
    .from(siteRating)
    .innerJoin(user, eq(user.id, siteRating.userId))
    .where(counted);
  const score =
    row && row.count >= RATINGS_TO_SHOW
      ? { average: Math.round(row.average! * 10) / 10, count: row.count }
      : null;
  await store.put(CACHE_KEY, JSON.stringify(score), { expirationTtl: CACHE_S });
  return score;
}

/** For the admin console: how many of each star count in public, and every rating, newest first. */
export async function listRatings(opts: {
  page: number;
  pageSize: number;
  comments: boolean;
  q: string;
}) {
  const like = `%${opts.q.replace(/[\\%_]/g, "\\$&")}%`;
  const only = and(
    opts.comments ? ne(siteRating.comment, "") : undefined,
    opts.q ? or(ilike(user.username, like), ilike(siteRating.comment, like)) : undefined,
  );
  const [stars, rows, [all]] = await Promise.all([
    db()
      .select({ stars: siteRating.stars, n: count() })
      .from(siteRating)
      .innerJoin(user, eq(user.id, siteRating.userId))
      .where(counted)
      .groupBy(siteRating.stars),
    db()
      .select({
        userId: siteRating.userId,
        username: user.username,
        stars: siteRating.stars,
        comment: siteRating.comment,
        updatedAt: siteRating.updatedAt,
        counted: sql<boolean>`${counted}`,
      })
      .from(siteRating)
      .innerJoin(user, eq(user.id, siteRating.userId))
      .where(only)
      .orderBy(desc(siteRating.updatedAt))
      .limit(opts.pageSize)
      .offset(opts.page * opts.pageSize),
    db()
      .select({ n: count() })
      .from(siteRating)
      .innerJoin(user, eq(user.id, siteRating.userId))
      .where(only),
  ]);
  const total = stars.reduce((n, s) => n + s.n, 0);
  return {
    spread: [5, 4, 3, 2, 1].map((s) => ({
      stars: s,
      n: stars.find((x) => x.stars === s)?.n ?? 0,
    })),
    counted: total,
    average: total ? stars.reduce((n, s) => n + s.stars * s.n, 0) / total : null,
    rows,
    total: all?.n ?? 0,
  };
}
