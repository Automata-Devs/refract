import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("ratings and the login guard", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { rateLimit, user } = await import("@/db/schema");
  const ratings = await import("./ratings");
  const guard = await import("./login-guard");
  const { exportUserData } = await import("./export");
  const run = Date.now().toString(36);
  const people = ["a", "b", "staff", "banned"].map((k) => ({
    id: `test-rate-${k}-${run}`,
    name: k,
    email: `rate_${k}_${run}@example.test`,
    username: `rate_${k}_${run}`,
    emailVerified: true,
    role: k === "staff" ? "moderator" : null,
    banned: k === "banned",
  }));
  const [a, b, staff, banned] = people.map((p) => p.id) as [string, string, string, string];
  const list = (over = {}) =>
    ratings.listRatings({ page: 0, pageSize: 50, comments: false, q: run, ...over });

  beforeAll(async () => {
    await db().insert(user).values(people);
  });
  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [a, b, staff, banned]));
  });

  it("keeps one rating a person, which they can change and take back", async () => {
    expect(await ratings.myRating(a)).toBeNull();
    await ratings.saveRating(a, { stars: 2, comment: "Slow" });
    await ratings.saveRating(a, { stars: 5, comment: "" });
    expect(await ratings.myRating(a)).toEqual({ stars: 5, comment: "" });
    expect((await exportUserData(a)).yourRatingOfRefract).toEqual({ stars: 5, comment: "" });
    await ratings.removeRating(a);
    expect(await ratings.myRating(a)).toBeNull();
  });

  it("counts members, not the team or banned accounts", async () => {
    const before = (await list()).counted;
    await ratings.saveRating(a, { stars: 4, comment: "Nice 100%" });
    await ratings.saveRating(b, { stars: 3, comment: "" });
    await ratings.saveRating(staff, { stars: 5, comment: "" });
    await ratings.saveRating(banned, { stars: 1, comment: "" });
    const all = await list();
    expect(all.counted).toBe(before + 2);
    expect(all.rows).toHaveLength(4);
    expect(all.rows.filter((r) => r.counted).map((r) => r.userId)).toEqual([b, a]);
    expect((await list({ comments: true })).rows.map((r) => r.comment)).toEqual(["Nice 100%"]);
    // A % in the search is just a character.
    expect((await list({ q: `rate%${run}` })).total).toBe(0);
  });

  it("refuses a rating outside 1 to 5 stars, even in the database", async () => {
    await expect(ratings.saveRating(a, { stars: 6, comment: "" })).rejects.toThrow();
  });

  it("asks for the bot check after a few wrong passwords, until the right one", async () => {
    const name = `Guard_${run}`;
    for (let i = 0; i < guard.ACCOUNT_TRIES; i++) {
      expect(await guard.loginNeedsCheck(name, null)).toBe(false);
      await guard.loginFailed(name, null);
    }
    expect(await guard.loginNeedsCheck(name.toLowerCase(), null)).toBe(true);
    expect(await guard.loginNeedsCheck(`${name}2`, null)).toBe(false);
    await guard.loginWorked(name);
    expect(await guard.loginNeedsCheck(name, null)).toBe(false);
  });

  it("counts wrong passwords per network too, without storing the address or the names", async () => {
    const ip = `203.0.113.${run}`;
    for (let i = 0; i < guard.NETWORK_TRIES; i++) await guard.loginFailed(`n${i}_${run}`, ip);
    expect(await guard.loginNeedsCheck(`fresh_${run}`, ip)).toBe(true);
    expect(await guard.loginNeedsCheck(`fresh_${run}`, "203.0.113.1")).toBe(false);
    const rows = await db().select({ key: rateLimit.key }).from(rateLimit);
    expect(rows.some((r) => r.key.includes(run))).toBe(false);
  });
});
