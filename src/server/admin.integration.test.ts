import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

const ban = (reason: string) => ({
  action: "ban_perm" as const,
  rule: "impersonation" as const,
  reason,
});

describe.skipIf(!hasDb)("admin tools", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { auditLog, block, profile, session, user } = await import("@/db/schema");
  const admin = await import("./admin");
  const profiles = await import("./profiles");
  const media = await import("./media");
  const { audit } = await import("./audit");
  const { moderationNotices } = await import("./moderation");
  const run = Date.now().toString(36);
  const mk = (name: string, role?: string) => ({
    id: `test-adm-${name}-${run}`,
    username: `adm_${name}_${run}`,
    role,
  });
  const staff = mk("staff", "admin");
  const other = mk("other", "admin");
  const target = mk("target");
  const owner = mk("owner", "owner");
  const mod = mk("mod", "moderator");
  const all = [staff, other, target, owner, mod];
  const roleOf = async (id: string) =>
    (await db().select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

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
      await profiles.createProfileForUser({
        userId: u.id,
        username: u.username,
        displayName: u.username,
      });
    }
    await profiles.setPublished((await profiles.firstPage(target.id))!, true);
  });

  afterAll(async () => {
    await db()
      .delete(auditLog)
      .where(inArray(auditLog.actorId, [staff.id, target.id, owner.id, mod.id]));
    await db()
      .delete(user)
      .where(
        inArray(
          user.id,
          all.map((u) => u.id),
        ),
      );
  });

  it("refuses to act on yourself or on other staff", async () => {
    expect(await admin.banUser(staff.id, staff.id, ban("testing the guard"))).toMatchObject({
      ok: false,
    });
    expect(await admin.banUser(staff.id, other.id, ban("testing the guard"))).toMatchObject({
      ok: false,
      error: "Remove their staff role first.",
    });
    expect(await admin.banUser(staff.id, mod.id, ban("testing the guard"))).toMatchObject({
      ok: false,
    });
    expect(await admin.deleteUser(staff.id, other.id, "testing the guard")).toMatchObject({
      ok: false,
    });
    expect(await admin.setRole(staff, staff.id, "user")).toMatchObject({ ok: false });
    const [o] = await db().select().from(user).where(eq(user.id, other.id));
    expect(o).toMatchObject({ banned: false, role: "admin" });
  });

  it("never lets an admin suspend, delete, sign out or demote the owner", async () => {
    const refused = { ok: false, error: "This is the owner's account." };
    expect(await admin.banUser(staff.id, owner.id, ban("testing the guard"))).toMatchObject(
      refused,
    );
    expect(await admin.deleteUser(staff.id, owner.id, "testing the guard")).toMatchObject(refused);
    expect(await admin.revokeSessions(staff, owner.id)).toMatchObject(refused);
    expect(await admin.setRole(staff, owner.id, "user")).toMatchObject({ ok: false });
    expect(await admin.setRole(staff, owner.id, "admin")).toMatchObject({ ok: false });
    expect(await admin.setRole(owner, owner.id, "user")).toMatchObject({ ok: false });
    const [o] = await db().select().from(user).where(eq(user.id, owner.id));
    expect(o).toMatchObject({ banned: false, role: "owner" });
    // The owner can still sign their own sessions out.
    expect(await admin.revokeSessions(owner, owner.id)).toEqual({ ok: true });
  });

  it("only lets the owner give or take away the admin role", async () => {
    const lost = { ok: false, error: "Only the owner can give or take away the admin role." };
    expect(await admin.setRole(staff, target.id, "admin")).toMatchObject(lost);
    expect(await admin.setRole(staff, other.id, "user")).toMatchObject(lost);
    expect(await admin.setRole(staff, other.id, "moderator")).toMatchObject(lost);
    expect(await roleOf(other.id)).toBe("admin");
    // Moderators can't change roles at all.
    expect(await admin.setRole(mod, target.id, "moderator")).toMatchObject({ ok: false });
    // An admin can make someone a moderator and take it away again.
    expect(await admin.setRole(staff, target.id, "moderator")).toEqual({ ok: true });
    expect(await roleOf(target.id)).toBe("moderator");
    expect(await admin.setRole(staff, target.id, "user")).toEqual({ ok: true });
    expect(await roleOf(target.id)).toBeNull();
    // The owner can make and unmake admins; losing powers signs them out.
    expect(await admin.setRole(owner, target.id, "admin")).toEqual({ ok: true });
    await db()
      .insert(session)
      .values({
        id: `s-role-${run}`,
        token: `t-role-${run}`,
        userId: target.id,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
    expect(await admin.setRole(owner, target.id, "moderator")).toEqual({ ok: true });
    expect(await db().select().from(session).where(eq(session.userId, target.id))).toHaveLength(0);
    expect(await admin.setRole(owner, target.id, "user")).toEqual({ ok: true });
    expect(await roleOf(target.id)).toBeNull();
  });

  it("lets moderators sign out regular users but not other staff", async () => {
    expect(await admin.revokeSessions(mod, other.id)).toMatchObject({
      ok: false,
      error: "Only an admin can sign out other staff.",
    });
    expect(await admin.revokeSessions(mod, target.id)).toEqual({ ok: true });
    expect(await admin.revokeSessions(staff, mod.id)).toEqual({ ok: true });
  });

  it("suspends an account: signed out, page gone, reason recorded and audited", async () => {
    await db()
      .insert(session)
      .values({
        id: `s-${run}`,
        token: `t-${run}`,
        userId: target.id,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
    expect(await profiles.getPublicProfile(target.username)).not.toBeNull();
    expect(await admin.banUser(staff.id, target.id, ban("Impersonation, terms §4"))).toEqual({
      ok: true,
    });
    expect(await profiles.getPublicProfile(target.username)).toBeNull();
    // Sessions stay: the next page they open shows the ban notice instead of signing them out.
    const [u] = await db().select().from(user).where(eq(user.id, target.id));
    expect(u).toMatchObject({
      banned: true,
      banExpires: null,
      banReason: "Impersonation, terms §4",
    });
    const [log] = await db()
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, target.id), eq(auditLog.action, "enforcement.ban_perm")))
      .orderBy(auditLog.id);
    expect(log).toMatchObject({ actorId: staff.id });

    // A permanent ban is an admin's to lift, and nobody lifts their own.
    expect(await admin.unbanUser(mod, target.id, "nope")).toMatchObject({ ok: false });
    expect(await admin.unbanUser(target, target.id, "nope")).toMatchObject({ ok: false });
    expect(await profiles.getPublicProfile(target.username)).toBeNull();
    expect(await admin.unbanUser(staff, target.id, "appeal accepted")).toEqual({ ok: true });
    expect(await profiles.getPublicProfile(target.username)).not.toBeNull();
  });

  it("only lets staff decide about content that isn't theirs or other staff's", async () => {
    const page = async (id: string) => (await profiles.getOwnProfile(id))!.id;
    const check = async (actor: typeof mod, profileId: string) =>
      (await admin.guardContent(actor, await admin.ownerOfContent({ profileId }))).ok;
    expect(await check(mod, await page(target.id))).toBe(true);
    expect(await check(mod, await page(mod.id))).toBe(false);
    expect(await check(mod, await page(owner.id))).toBe(false);
    expect(await check(staff, await page(other.id))).toBe(false);
    expect(await check(owner, await page(other.id))).toBe(true);
    expect(await check(owner, await page(owner.id))).toBe(true);
  });

  it("never lets staff hide their own page or the owner's", async () => {
    const mine = (await profiles.getOwnProfile(staff.id))!;
    const owners = (await profiles.getOwnProfile(owner.id))!;
    expect(await admin.suspendPage(staff.id, mine.id, "testing the guard")).toMatchObject({
      ok: false,
      error: "You can't hide your own page.",
    });
    expect(await admin.suspendPage(staff.id, owners.id, "testing the guard")).toMatchObject({
      ok: false,
    });
    expect((await profiles.getOwnProfile(staff.id))?.suspendedAt).toBeNull();
    expect((await profiles.getOwnProfile(owner.id))?.suspendedAt).toBeNull();
  });

  it("hides a page and tells the owner why (DSA statement of reasons)", async () => {
    const own = (await profiles.getOwnProfile(target.id))!;
    await admin.suspendPage(staff.id, own.id, "Phishing links, terms §5");
    expect(await profiles.getPublicProfile(target.username)).toBeNull();
    const notices = await moderationNotices(target.id);
    expect(notices[0]).toMatchObject({ pageSuspended: true, decision: "Phishing links, terms §5" });
    await db().update(profile).set({ suspendedAt: null }).where(eq(profile.id, own.id));
  });

  it("disables and re-enables a link", async () => {
    const res = await profiles.addLink(
      (await profiles.firstPage(target.id))!,
      { title: "x", url: "https://example.com/" },
      50,
    );
    if (!res.ok) throw new Error(res.error);
    expect(await admin.setLinkSafety(staff.id, res.id, "flagged", "Malware download")).toBe(true);
    expect(await profiles.getLinkTarget(res.id)).toMatchObject({ safety: "flagged" });
    expect((await moderationNotices(target.id)).some((n) => n.linkDisabled)).toBe(true);
    await admin.setLinkSafety(staff.id, res.id, "safe", "");
    const [b] = await db().select().from(block).where(eq(block.id, res.id));
    expect(b.safety).toBe("safe");
  });

  it("removes an upload, clears the avatar and notifies the owner", async () => {
    const key = media.newAvatarKey("webp");
    await media.putMedia(key, new Uint8Array([1, 2, 3]));
    await audit(target.id, "avatar.upload", { type: "media", id: key });
    await profiles.setAvatar((await profiles.firstPage(target.id))!, key);
    expect((await admin.listMedia(0)).rows.some((m) => m.key === key)).toBe(true);
    await admin.removeMedia(staff.id, key, "Graphic violence, terms §4");
    expect(await media.getMedia(key)).toBeNull();
    expect((await profiles.getOwnProfile(target.id))?.avatarKey).toBeNull();
    expect((await moderationNotices(target.id)).some((n) => n.mediaRemoved)).toBe(true);
    expect((await admin.listMedia(0)).rows.some((m) => m.key === key)).toBe(false);
  });

  it("searches safely: LIKE wildcards in the query are literal", async () => {
    expect((await admin.listUsers({ q: target.username, filter: "all", page: 0 })).total).toBe(1);
    expect((await admin.listUsers({ q: "%", filter: "all", page: 0 })).total).toBe(0);
    expect(
      (await admin.listUsers({ q: "", filter: "staff", page: 0 })).rows.map((r) => r.id),
    ).toEqual(expect.arrayContaining([staff.id, other.id, owner.id, mod.id]));
  });

  it("summarises the platform", async () => {
    const o = await admin.overview();
    expect(o.users.total).toBeGreaterThanOrEqual(3);
    expect(o.series).toHaveLength(30);
  });

  it("deletes an account with everything in it", async () => {
    expect(await admin.deleteUser(staff.id, target.id, "Requested by the owner")).toEqual({
      ok: true,
    });
    expect(await db().select().from(user).where(eq(user.id, target.id))).toHaveLength(0);
    const [log] = await db()
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "admin.delete_user"))
      .orderBy(auditLog.id)
      .limit(1)
      .offset(0);
    expect(log.metadata).not.toHaveProperty("email");
  });
});
