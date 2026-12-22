import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;
process.env.KV_FS_FALLBACK = "1";

const visitor = (ip: string, extra: Record<string, string> = {}) =>
  new Headers({
    "user-agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    "cf-connecting-ip": ip,
    "cf-ipcountry": "NL",
    ...extra,
  });

describe.skipIf(!hasDb)("analytics", async () => {
  const { db } = await import("@/db");
  const { event, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const analytics = await import("./analytics");
  const run = Date.now().toString(36);
  const owner = { id: `test-an-${run}`, username: `an_${run}` };
  const other = { id: `test-an2-${run}`, username: `an2_${run}` };
  const spam = { id: `test-an3-${run}`, username: `an3_${run}` };
  let profileId = "";
  let otherProfileId = "";
  let spamProfileId = "";
  let linkId = "";

  beforeAll(async () => {
    for (const u of [owner, other, spam]) {
      await db()
        .insert(user)
        .values({
          id: u.id,
          name: u.username,
          email: `${u.username}@example.test`,
          username: u.username,
          emailVerified: true,
        });
      await profiles.createProfileForUser({
        userId: u.id,
        username: u.username,
        displayName: u.username,
      });
    }
    await profiles.addLink(
      (await profiles.firstPage(owner.id))!,
      { title: "Shop", url: "https://example.com/" },
      50,
    );
    const own = (await profiles.getOwnProfile(owner.id))!;
    profileId = own.id;
    linkId = own.blocks[0].id;
    otherProfileId = (await profiles.getOwnProfile(other.id))!.id;
    spamProfileId = (await profiles.getOwnProfile(spam.id))!.id;
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [owner.id, other.id, spam.id]));
  });

  const view = (headers: Headers, referrer?: string, pid = profileId) =>
    analytics.recordEvent({ type: "view", headers, profileId: pid, ownerId: owner.id, referrer });

  it("records views and clicks with coarse attributes only", async () => {
    expect(await view(visitor("10.0.0.1"), "https://www.youtube.com/watch?v=x&secret=1")).toBe(
      true,
    );
    expect(await view(visitor("10.0.0.2"), "qr")).toBe(true);
    expect(
      await analytics.recordEvent({
        type: "click",
        headers: visitor("10.0.0.1"),
        profileId,
        ownerId: owner.id,
        blockId: linkId,
      }),
    ).toBe(true);
    const s = await analytics.getStats(profileId, 7);
    expect(s).toMatchObject({ views: 2, visitors: 2, clicks: 1 });
    expect(s.series).toHaveLength(7);
    expect(s.series.at(-1)).toMatchObject({ views: 2, clicks: 1 });
    expect(s.links[0]).toMatchObject({ id: linkId, title: "Shop", n: 1 });
    expect(s.referrers.map((r) => r.key).sort()).toEqual(["qr", "youtube.com"]);
    expect(s.countries[0]).toMatchObject({ key: "NL", n: 2 });
    expect(s.devices[0]).toMatchObject({ key: "mobile" });
  });

  it("ignores repeats, bots and prefetches", async () => {
    expect(await view(visitor("10.0.0.1"))).toBe(false); // same visitor within 30 minutes
    expect(
      await view(visitor("10.0.0.3", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })),
    ).toBe(false);
    expect(await view(visitor("10.0.0.4", { "sec-purpose": "prefetch" }))).toBe(false);
    expect((await analytics.getStats(profileId, 7)).views).toBe(2);
  });

  it("stops counting one connection that keeps changing browser", async () => {
    const page = (n: number) =>
      analytics.recordEvent({
        type: "view",
        headers: visitor("10.9.9.9", {
          "user-agent": `Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/${n}.0 Safari/537.36`,
        }),
        profileId: spamProfileId,
        ownerId: other.id,
      });
    expect(await page(1)).toBe(true);
    // Fill the day's allowance without a hundred round trips.
    const [first] = await db().select().from(event).where(eq(event.profileId, spamProfileId));
    const network = first!.visitorHash.split(".")[0];
    await db()
      .insert(event)
      .values(
        Array.from({ length: analytics.EVENTS_PER_IP - 1 }, (_, i) => ({
          profileId: spamProfileId,
          type: "view" as const,
          visitorHash: `${network}.${i}`,
        })),
      );
    expect(await page(2)).toBe(false);
    // Someone else, elsewhere, still counts.
    expect(await view(visitor("10.9.9.10"), undefined, spamProfileId)).toBe(true);
  });

  it("keeps each profile's numbers separate", async () => {
    expect(await view(visitor("10.0.0.1"), undefined, otherProfileId)).toBe(true);
    expect((await analytics.getStats(otherProfileId, 7)).views).toBe(1);
    expect((await analytics.getStats(profileId, 7)).views).toBe(2);
  });

  it("deletes events older than the owner's plan keeps them", async () => {
    const { event } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const old = new Date(Date.now() - 45 * 86_400_000); // free plan keeps 30 days
    await db()
      .insert(event)
      .values({ profileId, type: "view", visitorHash: "old", createdAt: old });
    await analytics.purgeExpired();
    const rows = await db()
      .select({ hash: event.visitorHash })
      .from(event)
      .where(eq(event.profileId, profileId));
    expect(rows.map((r) => r.hash)).not.toContain("old");
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });
});
