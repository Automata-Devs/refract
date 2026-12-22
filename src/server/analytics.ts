import "server-only";
import { and, count, countDistinct, desc, eq, gt, gte, lt, like, sql } from "drizzle-orm";
import { PLANS, limit } from "@/config/plans";
import { db } from "@/db";
import { block, event, profile } from "@/db/schema";
import { countryOf, deviceOf, isBot, referrerHostOf, visitorHash } from "@/lib/analytics";
import { auth } from "./auth";
import { kv } from "./kv";

/*
 * Cookieless analytics. A visitor is identified only by hash(daily salt, IP, user agent, profile).
 * The salt is random, lives in KV for two days and is never stored with events, so once it
 * expires nobody (including us) can link a hash back to an IP or across days or profiles.
 */

let saltCache: { day: string; salt: string } | null = null;

export async function dailySalt() {
  const day = new Date().toISOString().slice(0, 10);
  if (saltCache?.day === day) return saltCache.salt;
  const store = await kv("CACHE");
  const key = `analytics-salt:${day}`;
  let salt = await store.get(key, "text");
  if (!salt) {
    salt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    await store.put(key, salt, { expirationTtl: 2 * 86_400 });
  }
  saltCache = { day, salt };
  return salt;
}

const VIEW_DEDUPE_MS = 30 * 60_000;
const CLICK_DEDUPE_MS = 10_000;
/** Events counted per connection and page in a day, whatever browser it says it is. */
export const EVENTS_PER_IP = 100;

type Input = {
  type: "view" | "click";
  headers: Headers;
  profileId: string;
  ownerId: string;
  blockId?: string;
  referrer?: unknown;
};

/** Records one event, or nothing for bots, prefetches, repeats and the page's own owner. */
export async function recordEvent({ type, headers, profileId, ownerId, blockId, referrer }: Input) {
  const ua = headers.get("user-agent");
  if (isBot(ua, process.env.ANALYTICS_COUNT_HEADLESS === "1")) return false;
  if (/prefetch|prerender/i.test(headers.get("sec-purpose") ?? headers.get("purpose") ?? "")) {
    return false;
  }
  if (/better-auth\.session_token=/.test(headers.get("cookie") ?? "")) {
    const session = await auth().api.getSession({ headers });
    if (session?.user.id === ownerId) return false;
  }

  const ip = headers.get("cf-connecting-ip") ?? "local";
  const salt = await dailySalt();
  // The first part is the same for every browser behind one connection today, so changing the
  // user agent can't add endless views. It's salted and dies with the salt, like the rest.
  const network = (await visitorHash([salt, ip, profileId])).slice(0, 12);
  const hash = `${network}.${await visitorHash([salt, ip, ua!, profileId])}`;
  const since = new Date(Date.now() - (type === "view" ? VIEW_DEDUPE_MS : CLICK_DEDUPE_MS));
  const repeat = and(
    eq(event.visitorHash, hash),
    eq(event.type, type),
    blockId ? eq(event.blockId, blockId) : undefined,
    gt(event.createdAt, since),
  );
  const [{ seen, total }] = await db()
    .select({ seen: sql<number>`(count(*) filter (where ${repeat}))::int`, total: count() })
    .from(event)
    .where(
      and(
        eq(event.profileId, profileId),
        gt(event.createdAt, new Date(Date.now() - 86_400_000)),
        like(event.visitorHash, `${network}.%`),
      ),
    );
  if (seen || total >= EVENTS_PER_IP) return false;

  const host = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost").hostname;
  const insert = db()
    .insert(event)
    .values({
      profileId,
      blockId,
      type,
      visitorHash: hash,
      referrerHost: type === "view" ? referrerHostOf(referrer, host) : null,
      country: countryOf(headers.get("cf-ipcountry")),
      device: deviceOf(ua!),
    });
  if (type === "view") {
    await db().batch([
      insert,
      db()
        .update(profile)
        .set({ viewCount: sql`${profile.viewCount} + 1` })
        .where(eq(profile.id, profileId)),
    ]);
  } else {
    await insert;
  }
  if (Math.random() < 0.01) await purgeExpired();
  return true;
}

/**
 * Enforces the retention periods promised in the privacy policy. Runs opportunistically (about
 * one request in a hundred records an event), which is plenty at this scale and needs no cron.
 */
export async function purgeExpired() {
  const days = sql.join(
    PLANS.map((p) => sql`when ${p} then ${limit(p, "analyticsDays")}`),
    sql` `,
  );
  await db().batch([
    db().execute(sql`
      delete from event e using profile p, "user" u
      where e.profile_id = p.id and p.user_id = u.id
        and e.created_at < now() - make_interval(days => (case u.plan ${days} else 30 end)::int)`),
    db().execute(sql`delete from session where expires_at < now()`),
    db().execute(sql`delete from verification where expires_at < now()`),
    db().execute(sql`delete from rate_limit where last_request < ${Date.now() - 86_400_000}`),
    db().execute(
      sql`delete from report where status <> 'open' and handled_at < now() - interval '12 months'`,
    ),
    // Upload records stay as long as the account: they're what proves a file is the owner's.
    db().execute(
      sql`delete from audit_log where created_at < now() - interval '12 months' and action not in ('media.upload', 'avatar.upload', 'media.delete', 'admin.media.delete')`,
    ),
    // Invited waitlist entries: 30 days to use the invite, then the email goes.
    db().execute(sql`delete from waitlist where invited_at < now() - interval '30 days'`),
  ]);
  // Uploaded application documents live in KV, so they're cleaned up separately.
  const { purgeApplications } = await import("./applications");
  await purgeApplications();
}

/**
 * Everything for the analytics download: one row per day (visitors counted per day, as on the
 * screen) and every link that was clicked. `profileId` must come from the session.
 */
export async function getExport(profileId: string, days: number) {
  const since = sql`(date_trunc('day', now() at time zone 'utc') - ${days - 1}::int * interval '1 day')`;
  const [daily, links] = await Promise.all([
    db().execute<{ day: string; views: number; visitors: number; clicks: number }>(sql`
      select to_char(d, 'YYYY-MM-DD') as day,
        count(e.id) filter (where e.type = 'view')::int as views,
        count(distinct e.visitor_hash) filter (where e.type = 'view')::int as visitors,
        count(e.id) filter (where e.type = 'click')::int as clicks
      from generate_series(${since}, date_trunc('day', now() at time zone 'utc'), interval '1 day') d
      left join event e on e.profile_id = ${profileId}
        and e.created_at >= ${since} at time zone 'utc'
        and date_trunc('day', e.created_at at time zone 'utc') = d
      group by d order by d`),
    db()
      .select({ title: block.title, url: block.url, n: count() })
      .from(event)
      .leftJoin(block, eq(block.id, event.blockId))
      .where(
        and(
          eq(event.profileId, profileId),
          eq(event.type, "click"),
          gte(event.createdAt, sql`${since} at time zone 'utc'`),
        ),
      )
      .groupBy(event.blockId, block.title, block.url)
      .orderBy(desc(count())),
  ]);
  return { daily: daily.rows, links };
}

export type Stats = Awaited<ReturnType<typeof getStats>>;

/**
 * Owner-facing summary for the last `days` days (UTC). `profileId` must come from the session.
 * `keptDays` is how long the plan keeps events: with room for two periods, the one before is
 * summed up too, to compare with.
 */
export async function getStats(profileId: string, days: number, keptDays = 0) {
  const since = sql`(date_trunc('day', now() at time zone 'utc') - ${days - 1}::int * interval '1 day')`;
  const inRange = and(
    eq(event.profileId, profileId),
    gte(event.createdAt, sql`${since} at time zone 'utc'`),
  );
  const views = and(inRange, eq(event.type, "view"));
  const sums = {
    views: sql<number>`count(*) filter (where ${event.type} = 'view')::int`,
    visitors: sql<number>`count(distinct ${event.visitorHash}) filter (where ${event.type} = 'view')::int`,
    clicks: sql<number>`count(*) filter (where ${event.type} = 'click')::int`,
  };
  const before = and(
    eq(event.profileId, profileId),
    lt(event.createdAt, sql`${since} at time zone 'utc'`),
    gte(event.createdAt, sql`(${since} - ${days}::int * interval '1 day') at time zone 'utc'`),
  );

  const [totals, previous, series, links, referrers, countries, devices] = await Promise.all([
    db().select(sums).from(event).where(inRange),
    keptDays >= days * 2 ? db().select(sums).from(event).where(before) : [],
    db().execute<{ day: string; views: number; clicks: number }>(sql`
      select to_char(d, 'YYYY-MM-DD') as day,
        count(e.id) filter (where e.type = 'view')::int as views,
        count(e.id) filter (where e.type = 'click')::int as clicks
      from generate_series(${since}, date_trunc('day', now() at time zone 'utc'), interval '1 day') d
      left join event e on e.profile_id = ${profileId}
        and e.created_at >= ${since} at time zone 'utc'
        and date_trunc('day', e.created_at at time zone 'utc') = d
      group by d order by d`),
    db()
      .select({ id: event.blockId, title: block.title, n: count() })
      .from(event)
      .leftJoin(block, eq(block.id, event.blockId))
      .where(and(inRange, eq(event.type, "click")))
      .groupBy(event.blockId, block.title)
      .orderBy(desc(count()))
      .limit(10),
    top(event.referrerHost, views),
    top(event.country, views),
    top(event.device, views),
  ]);

  return {
    ...totals[0],
    /** The same number of days before that, or null when they aren't kept that long. */
    previous: previous[0] ?? null,
    series: series.rows,
    links,
    referrers,
    countries,
    devices,
  };
}

function top(
  column: typeof event.referrerHost | typeof event.country | typeof event.device,
  where: ReturnType<typeof and>,
) {
  return db()
    .select({ key: column, n: count(), visitors: countDistinct(event.visitorHash) })
    .from(event)
    .where(where)
    .groupBy(column)
    .orderBy(desc(count()))
    .limit(8);
}
