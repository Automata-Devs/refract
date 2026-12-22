import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

/** DSA notice-and-action: a report, the admin's decision, and what owner and public then see. */
describe.skipIf(!hasDb)("moderation", async () => {
  const { db } = await import("@/db");
  const { auditLog, profile, report, session, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const moderation = await import("./moderation");
  const { exportUserData } = await import("./export");
  const run = Date.now().toString(36);
  const owner = { id: `test-mod-owner-${run}`, username: `modowner_${run}` };
  const admin = { id: `test-mod-admin-${run}`, username: `modadmin_${run}` };
  const reports: string[] = [];
  let linkId = "";

  const file = async (link = "") => {
    const id = await moderation.createReport({
      reason: "phishing",
      profile: owner.username.toUpperCase(),
      link,
      details: "This link asks for my bank password.",
      email: "",
    });
    reports.push(id);
    return id;
  };

  beforeAll(async () => {
    for (const u of [owner, admin]) {
      await db()
        .insert(user)
        .values({
          id: u.id,
          name: u.username,
          email: `${u.username}@example.test`,
          username: u.username,
          emailVerified: true,
          role: u === admin ? "admin" : null,
        });
    }
    await profiles.createProfileForUser({
      userId: owner.id,
      username: owner.username,
      displayName: owner.username,
    });
    await db().update(profile).set({ published: true }).where(eq(profile.userId, owner.id));
    await profiles.addLink(
      (await profiles.firstPage(owner.id))!,
      { title: "Bank", url: "https://bank.example/" },
      50,
    );
    await profiles.addLink(
      (await profiles.firstPage(owner.id))!,
      { title: "Blog", url: "https://blog.example/" },
      50,
    );
    linkId = (await profiles.getOwnProfile(owner.id))!.blocks.find((b) => b.title === "Bank")!.id;
  });

  afterAll(async () => {
    await db().delete(auditLog).where(eq(auditLog.actorId, admin.id));
    if (reports.length) await db().delete(report).where(inArray(report.id, reports));
    await db()
      .delete(user)
      .where(inArray(user.id, [owner.id, admin.id]));
  });

  it("files a report against a page and one of its links", async () => {
    const id = await file(linkId);
    // The queue lists the 100 oldest: put it in front of whatever other tests left behind.
    await db()
      .update(report)
      .set({ createdAt: new Date(0) })
      .where(eq(report.id, id));
    const open = await moderation.listReports("open");
    expect(open.find((r) => r.id === id)).toMatchObject({
      slug: owner.username,
      blockId: linkId,
      blockTitle: "Bank",
    });
  });

  it("ignores a link id that belongs to another page", async () => {
    const id = await file("00000000-0000-4000-8000-000000000000");
    const [row] = await db().select().from(report).where(eq(report.id, id));
    expect(row.blockId).toBeNull();
    expect(row.profileId).not.toBeNull();
  });

  it("disables a link: hidden from the public page, frozen for the owner, explained to them", async () => {
    const id = reports[0];
    const decision = "Phishing page imitating a bank (Terms §5, art. 326 Sr).";
    expect(
      await moderation.decide(admin.id, { reportId: id, action: "disable_link", decision }),
    ).toEqual({ ok: true });

    const page = await profiles.getPublicProfile(owner.username);
    expect(page?.blocks.map((b) => b.title)).toEqual(["Blog"]);

    expect(
      await profiles.updateLink(owner.id, linkId, { title: "Bank", url: "https://other.example/" }),
    ).toBe(false);

    const notices = await moderation.moderationNotices(owner.id);
    expect(notices).toEqual([
      expect.objectContaining({ id, decision, blockTitle: "Bank", linkDisabled: true }),
    ]);

    const [log] = await db().select().from(auditLog).where(eq(auditLog.targetId, id));
    expect(log).toMatchObject({ actorId: admin.id, action: "moderation.disable_link" });
  });

  it("refuses to decide the same report twice", async () => {
    const result = await moderation.decide(admin.id, {
      reportId: reports[0],
      action: "dismiss",
      decision: "Second look, nothing wrong here at all.",
    });
    expect(result).toEqual({ ok: false, error: "This report was already handled" });
  });

  it("suspends a page and restores it", async () => {
    const id = await file();
    await moderation.decide(admin.id, {
      reportId: id,
      action: "suspend_page",
      decision: "Repeated phishing links after a warning.",
    });
    expect(await profiles.getPublicProfile(owner.username)).toBeNull();
    expect((await moderation.moderationNotices(owner.id)).some((n) => n.pageSuspended)).toBe(true);
    expect((await exportUserData(owner.id)).profiles[0].suspended).toBe(true);

    const p = (await profiles.getOwnProfile(owner.id))!;
    await moderation.restorePage(admin.id, p.id, "Appeal accepted");
    expect(await profiles.getPublicProfile(owner.username)).not.toBeNull();
  });

  it("bans an account: page gone, reason recorded, sessions kept for the notice", async () => {
    await db()
      .insert(session)
      .values({
        id: `s-${run}`,
        token: `t-${run}`,
        userId: owner.id,
        expiresAt: new Date(Date.now() + 60_000),
        updatedAt: new Date(),
      });
    const id = await file();
    await moderation.decide(admin.id, {
      reportId: id,
      action: "suspend_page",
      account: "ban_perm",
      decision: "Account used only to distribute malware.",
    });
    const [u] = await db().select().from(user).where(eq(user.id, owner.id));
    expect(u).toMatchObject({
      banned: true,
      banReason: "Account used only to distribute malware.",
    });
    expect(await db().select().from(session).where(eq(session.userId, owner.id))).toHaveLength(1);
    expect(await profiles.getPublicProfile(owner.username)).toBeNull();
  });

  it("exports the owner's data without secrets", async () => {
    const data = await exportUserData(owner.id);
    expect(data.user?.username).toBe(owner.username);
    expect(data.blocks.map((b) => b.title).sort()).toEqual(["Bank", "Blog"]);
    expect(data.moderationDecisions.length).toBeGreaterThanOrEqual(3);
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/token|password/i);
  });
});
