import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("account security", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { account, session, user } = await import("@/db/schema");
  const { handleOAuthUserInfo } = await import("better-auth/oauth2");
  const { auth } = await import("./auth");
  const run = Date.now().toString(36);
  const victim = { id: `test-sec-${run}`, username: `sec_${run}` };
  const email = `${victim.username}@example.test`;

  beforeAll(async () => {
    await db().insert(user).values({
      id: victim.id,
      name: victim.username,
      email,
      username: victim.username,
      emailVerified: true,
    });
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [victim.id]));
  });

  /** What Better Auth does when someone comes back from Discord with this profile. */
  const comeBackFromDiscord = async (accountId: string, emailVerified: boolean) => {
    const context = await auth().$context;
    return handleOAuthUserInfo(
      { context, headers: new Headers() } as unknown as Parameters<typeof handleOAuthUserInfo>[0],
      {
        userInfo: { id: accountId, name: "Someone", email, emailVerified },
        account: { providerId: "discord", accountId, accessToken: "test" },
        callbackURL: "/dashboard",
      } as unknown as Parameters<typeof handleOAuthUserInfo>[1],
    ).catch((e: unknown) => ({ error: String(e), data: null }));
  };
  const linked = () => db().select().from(account).where(eq(account.userId, victim.id));

  it("doesn't let an unverified Discord email into an existing account", async () => {
    const res = await comeBackFromDiscord(`9${run}`, false);
    expect(res.error).toBe("account not linked");
    expect(await linked()).toHaveLength(0);
    expect(await db().select().from(session).where(eq(session.userId, victim.id))).toHaveLength(0);
  });

  it("still joins the account when Discord says the email is verified", async () => {
    await comeBackFromDiscord(`8${run}`, true);
    expect(await linked()).toMatchObject([{ providerId: "discord", accountId: `8${run}` }]);
  });

  it("only changes a username through Settings", () => {
    const plugin = auth().options.plugins.find((p) => p.id === "username") as unknown as {
      options?: { immutableUsername?: boolean };
    };
    expect(plugin.options?.immutableUsername).toBe(true);
  });
});
