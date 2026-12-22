import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

/** Authorization tests: every mutation must be scoped to the acting user's own rows. */
describe.skipIf(!hasDb)("profile data access", async () => {
  const { db } = await import("@/db");
  const { block, profile, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const run = Date.now().toString(36);
  const alice = { id: `test-alice-${run}`, username: `alice_${run}` };
  const bob = { id: `test-bob-${run}`, username: `bob_${run}` };
  let aliceLink = "";

  beforeAll(async () => {
    for (const u of [alice, bob]) {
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
      (await profiles.firstPage(alice.id))!,
      { title: "Alice's link", url: "https://example.com/" },
      50,
    );
    aliceLink = (await profiles.getOwnProfile(alice.id))!.blocks[0].id;
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [alice.id, bob.id]));
  });

  it("imports links after the existing ones, in order, up to the block limit", async () => {
    const page = (await profiles.firstPage(bob.id))!;
    const added = await profiles.addImported(
      page,
      [
        { type: "link", title: "One", url: "https://one.example/" },
        { type: "social", title: "ignored", url: "https://github.com/bob" },
        { type: "link", title: "Three", url: "https://three.example/" },
      ],
      2,
    );
    expect(added).toBe(2);
    const blocks = (await profiles.getOwnProfile(bob.id))!.blocks;
    expect(blocks.map((b) => [b.type, b.title])).toEqual([
      ["link", "One"],
      ["social", ""],
    ]);
    expect(
      await profiles.addImported(
        page,
        [{ type: "link", title: "x", url: "https://x.example/" }],
        2,
      ),
    ).toBe(0);
    // Another user's page can't be imported into.
    await expect(
      profiles.addImported({ userId: alice.id, profileId: page.profileId }, [], 50),
    ).rejects.toThrow();
    await db().delete(block).where(eq(block.profileId, page.profileId));
  });

  it("stores and clears a link icon next to other link data", async () => {
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      featured: false,
      startsAt: null,
      endsAt: null,
      icon: { kind: "emoji", value: "🎧" },
    });
    const read = async () =>
      (await db().select({ data: block.data }).from(block).where(eq(block.id, aliceLink)))[0].data;
    expect(await read()).toMatchObject({ icon: { kind: "emoji", value: "🎧" } });
    // Bob can't change Alice's icon.
    await profiles.updateLinkSettings(bob.id, aliceLink, {
      featured: true,
      startsAt: null,
      endsAt: null,
      icon: { kind: "none" },
    });
    expect(await read()).toMatchObject({ icon: { kind: "emoji", value: "🎧" } });
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      featured: false,
      startsAt: null,
      endsAt: null,
      icon: { kind: "auto" },
    });
    expect(await read()).not.toHaveProperty("icon");
  });

  it("stores a link's picture, note and size without touching its other settings", async () => {
    const image = "im-00000000-0000-4000-8000-000000000000.webp";
    const plain = { featured: false, startsAt: null, endsAt: null };
    const read = async () =>
      (await db().select({ data: block.data }).from(block).where(eq(block.id, aliceLink)))[0].data;
    const [{ data: before }] = await db()
      .select({ data: block.data })
      .from(block)
      .where(eq(block.id, aliceLink));
    await db()
      .update(block)
      .set({ data: { ...before, maxClicks: 7 } })
      .where(eq(block.id, aliceLink));
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      ...plain,
      icon: { kind: "emoji", value: "🎧" },
      look: { image, note: 'Out "now"', size: "wide" },
    });
    expect(await read()).toMatchObject({
      maxClicks: 7,
      image,
      note: 'Out "now"',
      size: "wide",
      icon: { kind: "emoji", value: "🎧" },
    });
    // Back to plain: the keys go away again, the rest stays.
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      ...plain,
      look: { image: null, note: "", size: "auto" },
    });
    const after = await read();
    expect(after).toMatchObject({ maxClicks: 7, icon: { kind: "emoji" } });
    for (const key of ["image", "note", "size"]) expect(after).not.toHaveProperty(key);
    await db().update(block).set({ data: before }).where(eq(block.id, aliceLink));
  });

  it("creates a profile with the username as slug", async () => {
    expect((await profiles.getOwnProfile(alice.id))?.slug).toBe(alice.username);
    expect(await profiles.isSlugTaken(alice.username.toUpperCase())).toBe(true);
  });

  it("blocks another user from editing, hiding, deleting or reordering a link", async () => {
    await profiles.updateLink(bob.id, aliceLink, { title: "pwned", url: "https://evil.example/" });
    await profiles.setLinkVisible(bob.id, aliceLink, false);
    await profiles.deleteLink(bob.id, aliceLink);
    expect(await profiles.reorderLinks((await profiles.firstPage(bob.id))!, [aliceLink])).toBe(
      false,
    );
    const [row] = await db().select().from(block).where(eq(block.id, aliceLink));
    expect(row).toMatchObject({
      title: "Alice's link",
      url: "https://example.com/",
      visible: true,
    });
  });

  it("rejects reorders that don't list exactly the owner's links", async () => {
    expect(await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [])).toBe(false);
    expect(
      await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [aliceLink, aliceLink]),
    ).toBe(false);
    expect(await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [aliceLink])).toBe(
      true,
    );
  });

  it("hides drafts, suspended pages and hidden links from the public", async () => {
    expect(await profiles.getPublicProfile(alice.username)).toBeNull();
    await profiles.setPublished((await profiles.firstPage(alice.id))!, true);
    expect((await profiles.getPublicProfile(alice.username))?.blocks).toHaveLength(1);
    expect(await profiles.getLinkTarget(aliceLink)).toMatchObject({ url: "https://example.com/" });

    await profiles.setLinkVisible(alice.id, aliceLink, false);
    expect((await profiles.getPublicProfile(alice.username))?.blocks).toHaveLength(0);
    expect(await profiles.getLinkTarget(aliceLink)).toBeNull();

    await db().update(profile).set({ suspendedAt: new Date() }).where(eq(profile.userId, alice.id));
    expect(await profiles.getPublicProfile(alice.username)).toBeNull();
  });

  it("does not expose the owner id publicly", async () => {
    await db().update(profile).set({ suspendedAt: null }).where(eq(profile.userId, alice.id));
    const pub = await profiles.getPublicProfile(alice.username);
    expect(pub).not.toHaveProperty("userId");
  });

  it("enforces the plan's link limit", async () => {
    expect(
      await profiles.addLink(
        (await profiles.firstPage(bob.id))!,
        { title: "x", url: "https://example.com/" },
        0,
      ),
    ).toMatchObject({ ok: false });
  });

  it("blocks another user from changing a link's settings, a header or a theme", async () => {
    const header = await profiles.addHeader(
      (await profiles.firstPage(alice.id))!,
      { title: "Music" },
      50,
    );
    expect(header.ok).toBe(true);
    const headerId = header.ok ? header.id : "";
    await profiles.updateLinkSettings(bob.id, aliceLink, {
      featured: true,
      startsAt: null,
      endsAt: "2000-01-01T00:00:00.000Z",
    });
    await profiles.updateHeader(bob.id, headerId, { title: "pwned" });
    const rows = await db()
      .select()
      .from(block)
      .where(inArray(block.id, [aliceLink, headerId]));
    expect(rows.find((r) => r.id === aliceLink)).toMatchObject({ featured: false, endsAt: null });
    expect(rows.find((r) => r.id === headerId)).toMatchObject({ type: "header", title: "Music" });
    await profiles.deleteLink(alice.id, headerId);
  });

  it("hides scheduled links outside their window", async () => {
    await profiles.setPublished((await profiles.firstPage(alice.id))!, true);
    await profiles.setLinkVisible(alice.id, aliceLink, true);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      featured: true,
      startsAt: future,
      endsAt: null,
    });
    expect((await profiles.getPublicProfile(alice.username))?.blocks).toHaveLength(0);
    expect(await profiles.getLinkTarget(aliceLink)).toBeNull();
    await profiles.updateLinkSettings(alice.id, aliceLink, {
      featured: true,
      startsAt: null,
      endsAt: future,
    });
    expect((await profiles.getPublicProfile(alice.username))?.blocks[0]).toMatchObject({
      featured: true,
    });
    await profiles.setPublished((await profiles.firstPage(alice.id))!, false);
  });

  it("swaps avatars and reports the previous key for cleanup", async () => {
    const a = "av-00000000-0000-4000-8000-000000000001.webp";
    const b = "av-00000000-0000-4000-8000-000000000002.webp";
    expect(await profiles.setAvatar((await profiles.firstPage(alice.id))!, a)).toBeNull();
    expect(await profiles.setAvatar((await profiles.firstPage(alice.id))!, b)).toBe(a);
    const { mediaKeysOf } = await import("./media");
    expect(await mediaKeysOf(alice.id)).toEqual([b]);
    expect(await mediaKeysOf(bob.id)).toEqual([]);
  });

  it("orders social icons separately from page content", async () => {
    const social = await profiles.addSocial(
      (await profiles.firstPage(alice.id))!,
      { url: "https://github.com/alice" },
      50,
    );
    const embed = await profiles.addEmbed(
      (await profiles.firstPage(alice.id))!,
      {
        title: "",
        url: "https://youtu.be/dQw4w9WgXcQ",
        embed: { provider: "youtube", id: "dQw4w9WgXcQ" },
      },
      50,
    );
    if (!social.ok || !embed.ok) throw new Error("insert failed");
    expect(
      await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [embed.id, aliceLink]),
    ).toBe(true);
    expect(await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [social.id])).toBe(
      true,
    );
    expect(
      await profiles.reorderLinks((await profiles.firstPage(alice.id))!, [
        social.id,
        aliceLink,
        embed.id,
      ]),
    ).toBe(false);
    expect(await profiles.reorderLinks((await profiles.firstPage(bob.id))!, [social.id])).toBe(
      false,
    );
    await profiles.deleteLink(alice.id, social.id);
    await profiles.deleteLink(alice.id, embed.id);
  });
});

describe.skipIf(!hasDb)("profile extras", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { profile, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const { recordEvent } = await import("./analytics");
  const { readExtras } = await import("@/lib/validation/details");
  const run = Date.now().toString(36);
  const owner = { id: `test-extras-${run}`, username: `extras_${run}` };

  beforeAll(async () => {
    await db()
      .insert(user)
      .values({
        id: owner.id,
        name: owner.username,
        email: `${owner.username}@example.test`,
        username: owner.username,
        emailVerified: true,
      });
    await profiles.createProfileForUser({
      userId: owner.id,
      username: owner.username,
      displayName: owner.username,
    });
  });
  afterAll(async () => {
    await db().delete(user).where(eq(user.id, owner.id));
  });

  it("only exposes presence settings of live pages, and never other details", async () => {
    const own = (await profiles.getOwnProfile(owner.id))!;
    await profiles.updateExtras((await profiles.firstPage(owner.id))!, {
      pronouns: "they/them",
      location: "",
      status: { emoji: "", text: "" },
      showViews: true,
      sensitive: false,
      discordId: "94490510688792576",
      lastfm: "",
    });
    await profiles.updateExtras((await profiles.firstPage(owner.id))!, { hiddenBadges: ["early"] });
    expect(readExtras((await profiles.getOwnProfile(owner.id))!.details)).toMatchObject({
      pronouns: "they/them",
      hiddenBadges: ["early"],
    });
    expect(await profiles.getPresenceSettings(own.id)).toBeNull(); // not published yet
    await profiles.setPublished((await profiles.firstPage(owner.id))!, true);
    expect(await profiles.getPresenceSettings(own.id)).toEqual({
      discordId: "94490510688792576",
      lastfm: "",
    });
    expect((await profiles.getPublicProfile(owner.username))?.extras.pronouns).toBe("they/them");
  });

  it("counts each visitor's view once and keeps a running total", async () => {
    const own = (await profiles.getOwnProfile(owner.id))!;
    const headers = (ip: string) =>
      new Headers({
        "user-agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
        "cf-connecting-ip": ip,
      });
    for (const ip of ["198.51.100.1", "198.51.100.1", "198.51.100.2"]) {
      await recordEvent({
        type: "view",
        headers: headers(ip),
        profileId: own.id,
        ownerId: owner.id,
      });
    }
    expect((await profiles.getPublicProfile(owner.username))?.viewCount).toBe(2);
  });

  it("sets badges only through the staff path and ignores unknown ones on read", async () => {
    expect(
      await profiles.setBadges(owner.username.toUpperCase(), ["verified", "tester"]),
    ).toMatchObject({
      slug: owner.username,
    });
    await db()
      .update(profile)
      .set({ badges: ["verified", "made-up", "staff"] })
      .where(eq(profile.userId, owner.id));
    // Team badges come from the role, never from storage.
    const page = await profiles.getPublicProfile(owner.username);
    expect(page?.badges).toEqual(["verified"]);
    expect(page?.team).toEqual([]);
    expect(await profiles.setBadges("nobody_here_zz", ["verified"])).toBeNull();
  });

  it("gives team badges by role and doesn't send ones the owner took off", async () => {
    await db().update(user).set({ role: "moderator" }).where(eq(user.id, owner.id));
    try {
      const page = (await profiles.firstPage(owner.id))!;
      await profiles.updateExtras(page, { hiddenBadges: [] });
      expect((await profiles.getPublicProfile(owner.username))?.team).toEqual(["moderator"]);
      await profiles.updateExtras(page, { hiddenBadges: ["moderator"] });
      expect((await profiles.getPublicProfile(owner.username))?.team).toEqual([]);
      expect((await profiles.badgeFacts(owner.id)).team).toEqual(["moderator"]);
    } finally {
      await db().update(user).set({ role: null }).where(eq(user.id, owner.id));
    }
  });
});
