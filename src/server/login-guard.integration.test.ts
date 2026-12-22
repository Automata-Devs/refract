import { describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("the login guard", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { rateLimit } = await import("@/db/schema");
  const guard = await import("./login-guard");
  const run = Date.now().toString(36);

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
