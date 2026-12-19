import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

// Workers AI, answering like Llama Guard does: "unsafe" with a category for anything that says so.
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({
    env: {
      AI: {
        run: async (_model: string, input: { messages: { content: string }[] }) => ({
          response: /hateful/.test(input.messages[0]!.content) ? "\n\nunsafe\nS10" : "\n\nsafe",
        }),
      },
    },
  }),
}));

/** Profile fixes by staff and by auto-mod: notices, records, undo. */
describe.skipIf(!hasDb)("profile fixes", { timeout: 20_000 }, async () => {
  const { db } = await import("@/db");
  const { auditLog, modAction, profile, report, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const enforcement = await import("./enforcement");
  const admin = await import("./admin");
  const automod = await import("./automod");
  const moderation = await import("./moderation");
  const run = Date.now().toString(36);
  const mk = (name: string, role: string | null = null) => ({
    id: `test-fix-${name}-${run}`,
    username: `fix${name}_${run}`,
    role,
  });
  const member = mk("member");
  const other = mk("other");
  const mod = mk("mod", "moderator");
  const mod2 = mk("mod2", "moderator");
  const everyone = [member, other, mod, mod2];
  const page = async (u: { id: string }) => (await profiles.firstPage(u.id))!.profileId;
  const read = async (u: { id: string }) => {
    const [p] = await db().select().from(profile).where(eq(profile.userId, u.id));
    const [a] = await db().select().from(user).where(eq(user.id, u.id));
    return { ...p!, username: a!.username };
  };
  const reason = "Your bio broke our rules, so we removed it.";

  beforeAll(async () => {
    for (const u of everyone) {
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
      await profiles.createProfileForUser({
        userId: u.id,
        username: u.username,
        displayName: u.username,
      });
    }
    await db()
      .update(profile)
      .set({ bio: "Buy 10k followers now!!!", displayName: "FREE ROBUX", published: true })
      .where(eq(profile.userId, member.id));
  });

  afterAll(async () => {
    const ids = everyone.map((u) => u.id);
    await db().delete(report).where(inArray(report.subjectUserId, ids));
    await db().delete(auditLog).where(inArray(auditLog.actorId, ids));
    await db().delete(user).where(inArray(user.id, ids));
  });

  it("blanks a bio: a notice they must read, no strike, and undoing it puts it back", async () => {
    expect(
      await admin.fixProfile(mod.id, member.id, { action: "blank_bio", rule: "spam", reason }),
    ).toEqual({ ok: true });
    expect((await read(member)).bio).toBe("");
    expect(await enforcement.pendingNotice(member.id)).toBe(true);
    expect(await enforcement.strikeCount(member.id)).toBe(0);
    const [a] = await enforcement.history(member.id);
    expect(a).toMatchObject({ title: "Bio removed", kind: "note", rule: "spam" });
    expect(a!.evidence[0]).toMatchObject({ text: "Buy 10k followers now!!!" });
    // Nothing left to blank.
    expect(
      await admin.fixProfile(mod.id, member.id, { action: "blank_bio", rule: "spam", reason }),
    ).toMatchObject({ ok: false });

    await enforcement.acknowledge(member.id, a!.id);
    expect(await enforcement.pendingNotice(member.id)).toBe(false);
    expect(
      await admin.removeAction(mod2, a!.id, "Selling followers was a joke in context."),
    ).toEqual({ ok: true });
    expect((await read(member)).bio).toBe("Buy 10k followers now!!!");
  });

  it("replaces a username with a neutral one and moves the page; undo moves it back", async () => {
    expect(
      await admin.fixProfile(mod.id, member.id, {
        action: "reset_username",
        rule: "bad_name",
        reason: "Your username broke our rules, so we changed it.",
      }),
    ).toEqual({ ok: true });
    const renamed = await read(member);
    expect(renamed.username).toMatch(/^user_[a-z0-9]{6}$/);
    expect(renamed.slug).toBe(renamed.username);
    expect(await profiles.getPublicProfile(member.username)).toBeNull();
    expect(await profiles.getPublicProfile(renamed.username!)).not.toBeNull();

    // A chosen name must be valid and free.
    expect(
      await admin.fixProfile(mod.id, member.id, {
        action: "reset_username",
        rule: "bad_name",
        reason: "Your username broke our rules, so we changed it.",
        value: other.username,
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/taken/) });

    const [a] = await enforcement.history(member.id);
    await enforcement.reverse(mod2.id, a!.id, "Undo");
    expect(await read(member)).toMatchObject({ username: member.username, slug: member.username });
  });

  it("resets a display name to a chosen one or the username", async () => {
    await admin.fixProfile(mod.id, member.id, {
      action: "reset_display_name",
      rule: "bad_name",
      reason: "Your display name broke our rules, so we reset it.",
      value: "Calm Name",
    });
    expect((await read(member)).displayName).toBe("Calm Name");
  });

  it("follows rank: nobody fixes their own profile or another moderator's", async () => {
    expect(
      await admin.fixProfile(mod.id, mod.id, { action: "blank_bio", rule: "spam", reason }),
    ).toMatchObject({ ok: false });
    expect(
      await admin.fixProfile(mod.id, mod2.id, {
        action: "reset_display_name",
        rule: "bad_name",
        reason: "Your display name broke our rules.",
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/staff role/) });
  });

  it("fixes from a report, with no separate strike unless one is chosen", async () => {
    await db().update(profile).set({ bio: "spam spam spam" }).where(eq(profile.userId, other.id));
    const [r] = await db()
      .insert(report)
      .values({
        reason: "bad_bio",
        details: "Their bio is just spam.",
        profileId: await page(other),
        subjectUserId: other.id,
      })
      .returning();
    expect(
      await moderation.decide(mod.id, {
        reportId: r!.id,
        action: "blank_bio",
        decision: "Your bio was spam, so we removed it.",
      }),
    ).toEqual({ ok: true });
    expect((await read(other)).bio).toBe("");
    const rows = await db().select().from(modAction).where(eq(modAction.userId, other.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "note", reportId: r!.id });
  });

  it("auto-mod fixes a name or bio the AI finds a problem with, and tells them", async () => {
    const pid = await page(other);
    await db().update(profile).set({ bio: "a hateful bio" }).where(eq(profile.id, pid));
    await automod.aiFix({ userId: other.id, profileId: pid }, "blank_bio", "a hateful bio");
    expect((await read(other)).bio).toBe("");
    const [a] = await enforcement.history(other.id);
    expect(a).toMatchObject({ source: "auto", rule: "hate", title: "Bio removed" });
    expect(a!.reason).toMatch(/hate in your bio/);
    expect(await enforcement.pendingNotice(other.id)).toBe(true);

    // Safe text, or text that changed since it was checked, is left alone.
    await db().update(profile).set({ displayName: "Nice Person" }).where(eq(profile.id, pid));
    await automod.aiFix({ userId: other.id, profileId: pid }, "reset_display_name", "Nice Person");
    await automod.aiFix({ userId: other.id, profileId: pid }, "reset_display_name", "hateful");
    expect((await read(other)).displayName).toBe("Nice Person");
  });
});
