import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

/** Auto-mod, strikes and bans, appeals and staff review, end to end against the database. */
describe.skipIf(!hasDb)("auto-mod and enforcement", { timeout: 20_000 }, async () => {
  const { db } = await import("@/db");
  const { appeal, auditLog, modAction, profile, report, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const automod = await import("./automod");
  const enforcement = await import("./enforcement");
  const appeals = await import("./appeals");
  const moderation = await import("./moderation");
  const chat = await import("./chat");
  const admin = await import("./admin");
  const run = Date.now().toString(36);
  const mk = (name: string, role: string | null = null) => ({
    id: `test-enf-${name}-${run}`,
    username: `enf${name}_${run}`,
    role,
  });
  const member = mk("member");
  const spammer = mk("spam");
  const mod1 = mk("mod1", "moderator");
  const mod2 = mk("mod2", "moderator");
  const boss = mk("admin", "admin");
  const founder = mk("owner", "owner");
  const target = mk("target");
  const all = [member, spammer, mod1, mod2, boss, founder, target];
  const friends = [1, 2, 3, 4].map((n) => mk(`f${n}`));
  const everyone = [...all, ...friends];
  let pageId = "";

  beforeAll(async () => {
    for (const u of everyone)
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
      userId: member.id,
      username: member.username,
      displayName: member.username,
    });
    await db().update(profile).set({ published: true }).where(eq(profile.userId, member.id));
    pageId = (await profiles.firstPage(member.id))!.profileId;
  });

  afterAll(async () => {
    const ids = everyone.map((u) => u.id);
    await db().delete(report).where(inArray(report.subjectUserId, ids));
    await db().delete(auditLog).where(inArray(auditLog.actorId, ids));
    await db().delete(user).where(inArray(user.id, ids));
  });

  it("refuses clear rule breaks on save and says why", async () => {
    const res = await automod.screen(
      { id: member.id },
      { title: "Free stuff", url: "https://grabify.link/abc" },
      { profileId: pageId },
    );
    expect(res).toMatchObject({ ok: false, fields: { url: expect.any(String) } });
    const blocked = await automod.screen({ id: member.id }, { bio: "just kys" });
    expect(blocked).toMatchObject({ ok: false, fields: { bio: expect.any(String) } });
    // Ordinary content goes through.
    expect(
      await automod.screen({ id: member.id }, { title: "My blog", url: "https://example.com" }),
    ).toBeNull();
  });

  it("queues unsure content for staff once, not once per save", async () => {
    for (let i = 0; i < 2; i++)
      expect(
        await automod.screen(
          { id: member.id },
          { title: "Short", url: "https://bit.ly/abc" },
          { profileId: pageId },
        ),
      ).toBeNull();
    const auto = await db()
      .select()
      .from(report)
      .where(and(eq(report.subjectUserId, member.id), eq(report.autoRule, "link.shortener")));
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatchObject({ source: "auto", status: "open", reason: "spam" });
  });

  it("warns someone who keeps trying, once, and staff can review it", async () => {
    for (let i = 0; i < automod.REPEAT_LIMIT; i++)
      await automod.screen({ id: member.id }, { bio: "go kill yourself" });
    const warnings = await db()
      .select()
      .from(modAction)
      .where(and(eq(modAction.userId, member.id), eq(modAction.source, "auto")));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ kind: "warning", reviewStatus: "unreviewed" });
    expect(await enforcement.pendingNotice(member.id)).toBe(true);
    // A sixth try doesn't pile on a second warning the same day.
    await automod.screen({ id: member.id }, { bio: "go kill yourself" });
    expect(
      await db()
        .select()
        .from(modAction)
        .where(and(eq(modAction.userId, member.id), eq(modAction.source, "auto"))),
    ).toHaveLength(1);
    // A moderator confirms it; the person reads and acknowledges it.
    expect(
      await appeals.reviewDecision(mod1, { id: warnings[0]!.id, verdict: "confirmed", note: "" }),
    ).toEqual({ ok: true });
    await enforcement.acknowledge(member.id, warnings[0]!.id);
    expect(await enforcement.pendingNotice(member.id)).toBe(false);
  });

  it("climbs the strike ladder: one strike means a 1-day ban next", async () => {
    expect(await enforcement.suggestion(member.id, "spam")).toEqual({
      strikes: 1,
      action: "ban_1d",
    });
    // Serious rules skip two steps; child safety is zero tolerance.
    expect(await enforcement.suggestion(member.id, "malware")).toMatchObject({
      action: "ban_7d",
    });
    expect(await enforcement.suggestion(member.id, "child_safety")).toMatchObject({
      action: "ban_perm",
    });
  });

  it("bans for 3 days through a report: page hidden, notice can't be dismissed early", async () => {
    const reportId = await moderation.createReport({
      reason: "harassment",
      profile: member.username,
      link: "",
      details: "Their bio insults people by name.",
      email: "",
    });
    expect(
      await moderation.decide(mod1.id, {
        reportId,
        action: "dismiss",
        account: "ban_3d",
        decision: "x",
      }),
    ).toMatchObject({ ok: false });
    expect(
      await moderation.decide(mod1.id, {
        reportId,
        action: "suspend_page",
        account: "ban_3d",
        decision: "Your bio insulted another creator by name.",
      }),
    ).toEqual({ ok: true });
    const [u] = await db().select().from(user).where(eq(user.id, member.id));
    expect(u!.banned).toBe(true);
    expect(u!.banExpires!.getTime()).toBeGreaterThan(Date.now() + 2.9 * 86_400_000);
    expect(await profiles.getPublicProfile(member.username)).toBeNull();
    const ban = (await enforcement.history(member.id)).find((a) => a.kind === "ban")!;
    expect(ban).toMatchObject({ title: "Banned for 3 days", inForce: true });
    await expect(enforcement.acknowledge(member.id, ban.id)).rejects.toThrow(/ban ends/);
  });

  it("decides appeals: never by the original decider; overturning restores everything", async () => {
    const ban = (await enforcement.history(member.id)).find((a) => a.kind === "ban")!;
    await appeals.submitAppeal(
      member.id,
      ban.id,
      "That was a quote from a song, not aimed at anyone. Please look again at the context.",
    );
    await expect(appeals.submitAppeal(member.id, ban.id, "again ".repeat(20))).rejects.toThrow(
      /already appealed/,
    );
    const [a] = await db().select().from(appeal).where(eq(appeal.actionId, ban.id));
    const decision = "We looked again: it was a song lyric. The ban is removed.";
    expect(
      await appeals.decideAppeal(mod1, { id: a!.id, outcome: "overturned", decision }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/original decision/) });
    expect(
      await appeals.decideAppeal(mod2, { id: a!.id, outcome: "overturned", decision }),
    ).toEqual({ ok: true });
    const [u] = await db().select().from(user).where(eq(user.id, member.id));
    expect(u).toMatchObject({ banned: false, banExpires: null });
    expect(await profiles.getPublicProfile(member.username)).not.toBeNull();
    // The overturned ban no longer counts as a strike.
    expect(await enforcement.strikeCount(member.id)).toBe(1);
  });

  it("reduces a ban on appeal, and only admins touch permanent bans", async () => {
    const perm = (await enforcement.issueAction({
      userId: member.id,
      action: "ban_perm",
      rule: "impersonation",
      reason: "Pretending to be a well-known streamer.",
      source: "staff",
      createdBy: boss.id,
    }))!;
    await appeals.submitAppeal(
      member.id,
      perm,
      "I'm a fan account, I'll make that clear. ".repeat(2),
    );
    const [a] = await db().select().from(appeal).where(eq(appeal.actionId, perm));
    const decision = "Fan accounts are fine when labelled: reduced to a 7-day ban.";
    expect(
      await appeals.decideAppeal(mod2, {
        id: a!.id,
        outcome: "reduced",
        reduceTo: "ban_7d",
        decision,
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/admin/) });
    expect(
      await appeals.reviewDecision(mod2, { id: perm, verdict: "overturned", note: "x".repeat(30) }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/admin/) });
    // The admin made it, so a different admin... there is none here: an admin can't decide their
    // own call either.
    expect(
      await appeals.decideAppeal(boss, {
        id: a!.id,
        outcome: "reduced",
        reduceTo: "ban_7d",
        decision,
      }),
    ).toMatchObject({ ok: false });
    await db().update(modAction).set({ createdBy: mod1.id }).where(eq(modAction.id, perm));
    expect(
      await appeals.decideAppeal(boss, {
        id: a!.id,
        outcome: "reduced",
        reduceTo: "ban_7d",
        decision,
      }),
    ).toEqual({ ok: true });
    const [u] = await db().select().from(user).where(eq(user.id, member.id));
    expect(u!.banned).toBe(true);
    expect(u!.banExpires).not.toBeNull();
    await enforcement.reverse(boss.id, perm, "cleanup");
  });

  it("stops the same message being pasted into many chats", async () => {
    const body = "Check out my new page, link in bio!!";
    for (const f of friends.slice(0, 3))
      await chat.sendMessage(spammer.id, { toUserId: f.id, body });
    await expect(chat.sendMessage(spammer.id, { toUserId: friends[3]!.id, body })).rejects.toThrow(
      /same message/,
    );
    const flagged = await db()
      .select()
      .from(report)
      .where(and(eq(report.subjectUserId, spammer.id), eq(report.autoRule, "chat.mass_message")));
    expect(flagged).toHaveLength(1);
    // Clear rule breaks in messages never arrive.
    await expect(
      chat.sendMessage(spammer.id, { toUserId: friends[0]!.id, body: "kys" }),
    ).rejects.toThrow();
  }, 30_000);

  it("counts what each staff member handled", async () => {
    const team = await appeals.teamStats(30);
    expect(team.find((t) => t.id === mod2.id)).toMatchObject({ appeals: 1 });
    expect(team.find((t) => t.id === mod1.id)).toMatchObject({ decisions: 1, reviews: 1 });
  });

  it("lets the owner do everything: answer appeals and review their own calls, act on staff", async () => {
    const ban = (await enforcement.issueAction({
      userId: target.id,
      action: "ban_1d",
      rule: "harassment",
      reason: "Insults aimed at another member.",
      source: "staff",
      createdBy: founder.id,
    }))!;
    // Anyone else who made the call has to hand the review on; the owner doesn't.
    expect(
      await appeals.reviewDecision(founder, { id: ban, verdict: "confirmed", note: "" }),
    ).toEqual({ ok: true });
    await appeals.submitAppeal(
      target.id,
      ban,
      "I fell over onto the keyboard, honestly. ".repeat(2),
    );
    const [a] = await db().select().from(appeal).where(eq(appeal.actionId, ban));
    expect(
      await appeals.decideAppeal(founder, {
        id: a!.id,
        outcome: "overturned",
        decision: "Fair enough, it was an accident. The ban is removed.",
      }),
    ).toEqual({ ok: true });
    const [u] = await db().select().from(user).where(eq(user.id, target.id));
    expect(u).toMatchObject({ banned: false });

    // Admins remove a staff role before acting on the account; the owner acts directly.
    const warn = {
      action: "warning" as const,
      rule: "spam" as const,
      reason: "Spamming the queue.",
    };
    expect(await admin.banUser(boss.id, mod1.id, warn)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/staff role/),
    });
    expect(await admin.banUser(founder.id, mod1.id, warn)).toEqual({ ok: true });
    // Nobody actions the owner's account, the owner included.
    expect(await admin.banUser(boss.id, founder.id, warn)).toMatchObject({ ok: false });
  });

  it("tells people on Discord too, only when it's linked, and never fails without it", async () => {
    const { account } = await import("@/db/schema");
    const { useDmForTests } = await import("./discord-notice");
    const sent: { to: string; text: string }[] = [];
    let broken = false;
    useDmForTests(async (to, message) => {
      if (broken) throw new Error("Discord is down");
      sent.push({ to, text: JSON.stringify(message) });
      return true;
    });
    try {
      const u = friends[3]!;
      const act = (action: "warning" | "ban_1d") =>
        enforcement.issueAction({
          userId: u.id,
          action,
          rule: "spam",
          reason: "Same link everywhere",
          source: "staff",
          createdBy: boss.id,
        });
      await act("warning");
      expect(sent).toHaveLength(0);

      await db()
        .insert(account)
        .values({
          id: `acc-${u.id}`,
          userId: u.id,
          providerId: "discord",
          accountId: "123456789012345678",
        });
      const ban = (await act("ban_1d"))!;
      expect(sent).toHaveLength(1);
      expect(sent[0]!.to).toBe("123456789012345678");
      expect(sent[0]!.text).toContain("Banned for 1 day");
      expect(sent[0]!.text).toContain("Same link everywhere");

      expect(await admin.removeAction({ id: boss.id, role: "admin" }, ban, "Our mistake")).toEqual({
        ok: true,
      });
      expect(sent).toHaveLength(2);
      expect(sent[1]!.text).toContain("Our mistake");

      await act("ban_1d");
      await admin.unbanUser({ id: boss.id, role: "admin" }, u.id, "Fine now");
      expect(sent).toHaveLength(4);
      expect(sent[3]!.text).toContain("Your ban was lifted");

      broken = true;
      expect(await act("warning")).toEqual(expect.any(String));
    } finally {
      useDmForTests(null);
    }
  });

  it("still deletes an account that has a page and auto-mod reports about it", async () => {
    const mine = await db()
      .select({ id: report.id })
      .from(report)
      .where(eq(report.subjectUserId, member.id));
    expect(mine.length).toBeGreaterThan(0);
    expect(await admin.deleteUser(boss.id, member.id, "test cleanup")).toEqual({ ok: true });
    // The reports stay as a record, detached from the deleted account.
    const kept = await db()
      .select()
      .from(report)
      .where(
        inArray(
          report.id,
          mine.map((r) => r.id),
        ),
      );
    expect(kept.every((r) => r.subjectUserId === null && r.profileId === null)).toBe(true);
    await db()
      .delete(report)
      .where(
        inArray(
          report.id,
          mine.map((r) => r.id),
        ),
      );
  });
});
