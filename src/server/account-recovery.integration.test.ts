import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("account recovery tools and mutes", async () => {
  const { db } = await import("@/db");
  const { account, auditLog, session, twoFactor, user } = await import("@/db/schema");
  const { hashPassword, verifyPassword } = await import("better-auth/crypto");
  const admin = await import("./admin");
  const chat = await import("./chat");
  const { issueAction, mutedUntil, reverse } = await import("./enforcement");
  const run = Date.now().toString(36);
  const mk = (name: string, role?: string) => ({
    id: `test-rec-${name}-${run}`,
    username: `rec_${name}_${run}`,
    role: role ?? null,
  });
  const adm = mk("admin", "admin");
  const mod = mk("mod", "moderator");
  const target = mk("target");
  const friend = mk("friend");
  const all = [adm, mod, target, friend];
  const OLD = "an old password nobody should keep";
  const passwordOf = async (id: string) =>
    (await db().select({ p: account.password }).from(account).where(eq(account.userId, id)))[0]?.p;
  const logged = async (action: string) =>
    db().select().from(auditLog).where(eq(auditLog.action, action));

  beforeAll(async () => {
    for (const u of all) {
      await db()
        .insert(user)
        .values({
          id: u.id,
          name: u.username,
          email: `${u.username}@example.test`,
          username: u.username,
          emailVerified: true,
          role: u.role,
        });
      await db()
        .insert(account)
        .values({
          id: `acct-${u.id}`,
          accountId: u.id,
          providerId: "credential",
          userId: u.id,
          password: await hashPassword(OLD),
          updatedAt: new Date(),
        });
    }
  });

  afterAll(async () => {
    await db()
      .delete(auditLog)
      .where(inArray(auditLog.actorId, [adm.id, mod.id]));
    await db()
      .delete(user)
      .where(
        inArray(
          user.id,
          all.map((u) => u.id),
        ),
      );
  });

  it("lets a moderator email a reset link, but not to staff", async () => {
    expect(await admin.sendPasswordReset(mod, target.id, "ticket 41: forgot password")).toEqual({
      ok: true,
    });
    // The old password still works until they use the link.
    expect(await verifyPassword({ hash: (await passwordOf(target.id))!, password: OLD })).toBe(
      true,
    );
    expect((await logged("admin.password_reset_link")).some((r) => r.targetId === target.id)).toBe(
      true,
    );
    expect(await admin.sendPasswordReset(mod, adm.id, "ticket 42: testing guard")).toMatchObject({
      ok: false,
    });
  });

  it("forces a reset: old password dead, every device signed out, admins only", async () => {
    await db()
      .insert(session)
      .values({
        id: `sess-${run}`,
        token: `tok-${run}`,
        userId: target.id,
        expiresAt: new Date(Date.now() + 3600_000),
        updatedAt: new Date(),
      });
    expect(await admin.forcePasswordReset(mod, target.id, "looks taken over")).toMatchObject({
      ok: false,
      error: "Only an admin can do this.",
    });
    expect(await admin.forcePasswordReset(adm, target.id, "looks taken over")).toEqual({
      ok: true,
    });
    expect(await verifyPassword({ hash: (await passwordOf(target.id))!, password: OLD })).toBe(
      false,
    );
    expect(await db().select().from(session).where(eq(session.userId, target.id))).toHaveLength(0);
  });

  it("turns off two-step login for a locked-out user", async () => {
    await db().update(user).set({ twoFactorEnabled: true }).where(eq(user.id, target.id));
    await db()
      .insert(twoFactor)
      .values({ id: `tf-${run}`, secret: "s", backupCodes: "c", userId: target.id });
    expect(await admin.disableTwoFactor(mod, target.id, "proved with id photo")).toMatchObject({
      ok: false,
    });
    expect(await admin.disableTwoFactor(adm, target.id, "proved with id photo")).toEqual({
      ok: true,
    });
    const [u] = await db()
      .select({ on: user.twoFactorEnabled })
      .from(user)
      .where(eq(user.id, target.id));
    expect(u?.on).toBe(false);
    expect(await db().select().from(twoFactor).where(eq(twoFactor.userId, target.id))).toHaveLength(
      0,
    );
    expect(await admin.disableTwoFactor(adm, target.id, "proved with id photo")).toMatchObject({
      ok: false,
      error: "Two-step login is already off.",
    });
  });

  it("a mute blocks sending messages until it's removed", async () => {
    const id = await issueAction({
      userId: friend.id,
      action: "mute_1d",
      rule: "spam",
      reason: "Sent the same advert to dozens of people.",
      source: "staff",
      createdBy: adm.id,
    });
    expect(await mutedUntil(friend.id)).toBeInstanceOf(Date);
    await expect(
      chat.sendMessage(friend.id, { toUserId: target.id, body: "buy my stuff" }),
    ).rejects.toThrow(/can't send messages until/);
    await reverse(adm.id, id!, "Removed while testing.");
    expect(await mutedUntil(friend.id)).toBeNull();
    // A mute isn't a ban: the account stays active.
    const [u] = await db().select({ banned: user.banned }).from(user).where(eq(user.id, friend.id));
    expect(u?.banned).toBeFalsy();
  });
});
