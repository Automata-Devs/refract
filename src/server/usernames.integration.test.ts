import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

// Billing switched on, so free accounts get the shorter limit.
vi.mock("@/config/billing", async (original) => {
  const real = await original<typeof import("@/config/billing")>();
  return { ...real, billing: { ...real.billing, onSale: true } };
});
process.env.POLAR_ACCESS_TOKEN = "polar_test_token";
process.env.POLAR_WEBHOOK_SECRET = "whsec_dGVzdA==";
process.env.POLAR_PRODUCT = "prod_prism";
process.env.POLAR_PRODUCT_MONTHLY = "prod_month";
process.env.POLAR_PRODUCT_YEARLY = "prod_year";

const signedIn: { current: Record<string, unknown> | null } = { current: null };
vi.mock("@/server/session", () => ({
  requireUser: async () => signedIn.current,
  getSession: async () => (signedIn.current ? { user: signedIn.current } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

describe.skipIf(!hasDb)("username length by plan", async () => {
  const { lengthProblem, usernameMax } = await import("./usernames");

  it("gives free accounts 20 characters and Refract Prism 50", () => {
    expect(usernameMax({ plan: "free" })).toBe(20);
    expect(usernameMax({ plan: "plus" })).toBe(50);
    expect(usernameMax()).toBe(20);
    expect(lengthProblem("a", { plan: "free" })).toBeNull();
    expect(lengthProblem("a".repeat(20), { plan: "free" })).toBeNull();
    expect(lengthProblem("a".repeat(21), { plan: "free" })).toMatch(/at most 20.*up to 50/);
    expect(lengthProblem("a".repeat(50), { plan: "plus" })).toBeNull();
    expect(lengthProblem("a".repeat(51), { plan: "plus" })).toBe("Use at most 50 characters.");
  });
});

describe.skipIf(!hasDb)("changing your username", async () => {
  const { db } = await import("@/db");
  const { auditLog, profile, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const { changeUsername } = await import("@/app/dashboard/settings/username-actions");
  const { renameStatus } = await import("./usernames");
  const run = Date.now().toString(36);
  const me = { id: `test-rename-${run}`, username: `rn_${run}`, plan: "free" };
  const other = { id: `test-rename-o-${run}`, username: `rno_${run}` };

  const add = async (u: { id: string; username: string }) => {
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
  };
  const nameNow = async () =>
    (await db().select({ u: user.username }).from(user).where(eq(user.id, me.id)))[0].u;
  const slugs = async () =>
    (await db().select({ s: profile.slug }).from(profile).where(eq(profile.userId, me.id))).map(
      (r) => r.s,
    );

  beforeAll(async () => {
    await add(me);
    await add(other);
  });
  afterAll(async () => {
    await db().delete(auditLog).where(eq(auditLog.actorId, me.id));
    await db().delete(user).where(eq(user.id, me.id));
    await db().delete(user).where(eq(user.id, other.id));
  });

  const as = (patch: Record<string, unknown> = {}) => {
    signedIn.current = { ...me, username: patch.username ?? me.username, ...patch };
  };

  it("numbers accounts in sign-up order and shows the number on the page", async () => {
    const rows = await db()
      .select({ id: user.id, uid: user.uid })
      .from(user)
      .where(eq(user.email, `${other.username}@example.test`));
    const [mine] = await db().select({ uid: user.uid }).from(user).where(eq(user.id, me.id));
    expect(rows[0].uid).toBeGreaterThan(mine.uid);
    const page = await profiles.getPublicProfile(me.username);
    if (page) expect(page.uid).toBe(mine.uid);
    const { listUsers } = await import("./admin");
    for (const q of [`#${mine.uid}`, String(mine.uid), `UID ${mine.uid}`]) {
      const found = await listUsers({ q, filter: "all", page: 0 });
      expect(found.rows.map((r) => r.id)).toContain(me.id);
    }
  });

  it("refuses names that are taken, invalid or too long for the plan", async () => {
    as();
    expect((await changeUsername(other.username)).ok).toBe(false);
    expect((await changeUsername("Bad Name!")).ok).toBe(false);
    expect((await changeUsername("dashboard")).ok).toBe(false);
    const long = `l${run}`.padEnd(30, "x");
    const res = await changeUsername(long);
    expect(res).toMatchObject({ ok: false, fields: { username: expect.stringMatching(/20/) } });
    expect(await nameNow()).toBe(me.username);
  });

  it("lets Refract Prism use up to 50 characters", async () => {
    as({ plan: "plus" });
    const long = `l${run}`.padEnd(45, "x");
    expect(await changeUsername(long)).toEqual({ ok: true });
    expect(await nameNow()).toBe(long);
    expect(await slugs()).toContain(long);
    me.username = long;
  });

  // Moves earlier changes back in time, as if they were made `days` ago.
  const age = (days: number) =>
    db()
      .update(auditLog)
      .set({ createdAt: new Date(Date.now() - days * 86_400_000) })
      .where(and(eq(auditLog.actorId, me.id), eq(auditLog.action, "account.rename_username")));

  it("waits 7 days between changes, then moves the page and frees the old name", async () => {
    as();
    const a = `a${run}`.slice(0, 20);
    const res = await changeUsername(a);
    expect(res).toMatchObject({
      ok: false,
      error: expect.stringMatching(/changed your username recently/),
    });
    await age(8);
    expect(await renameStatus(me.id)).toEqual({ left: 2, nextAt: null });
    expect(await changeUsername(a)).toEqual({ ok: true });
    me.username = a;
    as();
    expect(await slugs()).toEqual([a]);
    expect(await profiles.isSlugTaken(`l${run}`.padEnd(45, "x"))).toBe(false);
    const status = await renameStatus(me.id);
    expect(status.left).toBe(1);
    expect(status.nextAt!.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
  });

  it("stops after 3 changes in 30 days", async () => {
    await age(8);
    as();
    const b = `b${run}`.slice(0, 20);
    expect(await changeUsername(b)).toEqual({ ok: true });
    me.username = b;
    await age(8);
    as();
    const res = await changeUsername(`c${run}`.slice(0, 20));
    expect(res).toMatchObject({
      ok: false,
      error: expect.stringMatching(/used your 3 username changes/),
    });
    expect(await nameNow()).toBe(b);
    // Once the oldest falls out of the 30 days, one is free again.
    await age(31);
    expect((await renameStatus(me.id)).left).toBe(3);
  });
});
