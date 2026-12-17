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
    await profiles.addLink(alice.id, { title: "Alice's link", url: "https://example.com/" }, 50);
    aliceLink = (await profiles.getOwnProfile(alice.id))!.blocks[0].id;
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [alice.id, bob.id]));
  });

  it("creates a profile with the username as slug", async () => {
    expect((await profiles.getOwnProfile(alice.id))?.slug).toBe(alice.username);
    expect(await profiles.isSlugTaken(alice.username.toUpperCase())).toBe(true);
  });

  it("blocks another user from editing, hiding, deleting or reordering a link", async () => {
    await profiles.updateLink(bob.id, aliceLink, { title: "pwned", url: "https://evil.example/" });
    await profiles.setLinkVisible(bob.id, aliceLink, false);
    await profiles.deleteLink(bob.id, aliceLink);
    expect(await profiles.reorderLinks(bob.id, [aliceLink])).toBe(false);
    const [row] = await db().select().from(block).where(eq(block.id, aliceLink));
    expect(row).toMatchObject({
      title: "Alice's link",
      url: "https://example.com/",
      visible: true,
    });
  });

  it("rejects reorders that don't list exactly the owner's links", async () => {
    expect(await profiles.reorderLinks(alice.id, [])).toBe(false);
    expect(await profiles.reorderLinks(alice.id, [aliceLink, aliceLink])).toBe(false);
    expect(await profiles.reorderLinks(alice.id, [aliceLink])).toBe(true);
  });

  it("hides drafts, suspended pages and hidden links from the public", async () => {
    expect(await profiles.getPublicProfile(alice.username)).toBeNull();
    await profiles.setPublished(alice.id, true);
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
      await profiles.addLink(bob.id, { title: "x", url: "https://example.com/" }, 0),
    ).toMatchObject({ ok: false });
  });
});
