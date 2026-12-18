import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("several pages per account", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { block, profile, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const run = Date.now().toString(36);
  const a = { id: `test-pg-a-${run}`, username: `pg_a_${run}` };
  const b = { id: `test-pg-b-${run}`, username: `pg_b_${run}` };

  beforeAll(async () => {
    for (const u of [a, b]) {
      await db()
        .insert(user)
        .values({
          id: u.id,
          name: u.username,
          email: `${u.username}@example.test`,
          username: u.username,
          emailVerified: true,
        });
      await profiles.createProfileForUser({ userId: u.id, username: u.username, displayName: "P" });
    }
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [a.id, b.id]));
  });

  it("creates pages up to the limit, in the shared address space", async () => {
    const slug = `pg_x_${run}`;
    const made = await profiles.createPage(a.id, { slug, displayName: "Side project" }, 3);
    if (!made.ok) throw new Error(made.error);
    expect(await profiles.isExtraPageSlug(slug)).toBe(true);
    expect(await profiles.isExtraPageSlug(a.username)).toBe(false);
    expect(await profiles.isSlugTaken(slug.toUpperCase())).toBe(true);

    expect(await profiles.createPage(b.id, { slug, displayName: "Mine" }, 3)).toEqual(
      expect.objectContaining({ ok: false, field: "slug" }),
    );
    expect(await profiles.createPage(b.id, { slug: a.username, displayName: "Mine" }, 3)).toEqual(
      expect.objectContaining({ ok: false, field: "slug" }),
    );
    const third = await profiles.createPage(a.id, { slug: `pg_y_${run}`, displayName: "Y" }, 3);
    expect(third.ok).toBe(true);
    expect(await profiles.createPage(a.id, { slug: `pg_z_${run}`, displayName: "Z" }, 3)).toEqual(
      expect.objectContaining({ ok: false, error: "You can have up to 3 pages" }),
    );

    const pages = await profiles.listOwnPages(a.id);
    expect(pages.map((p) => p.slug)).toEqual([a.username, slug, `pg_y_${run}`]);
    expect(pages[1].published).toBe(false); // new pages start as drafts
  });

  it("edits only the page it names, and only for its owner", async () => {
    const [first, second] = await profiles.listOwnPages(a.id);
    const ref = { userId: a.id, profileId: second.id };
    await profiles.updateProfileDetails(ref, { displayName: "Renamed", bio: "Hi" });
    await profiles.setPublished(ref, true);
    const added = await profiles.addLink(ref, { title: "Shop", url: "https://shop.example/" }, 50);
    if (!added.ok) throw new Error(added.error);

    const firstNow = (await profiles.getOwnProfile(a.id))!;
    expect(firstNow.id).toBe(first.id);
    expect(firstNow.displayName).toBe("P");
    expect(firstNow.blocks).toHaveLength(0);
    const secondNow = (await profiles.getOwnProfile(a.id, second.id))!;
    expect(secondNow.displayName).toBe("Renamed");
    expect(secondNow.blocks.map((x) => x.title)).toEqual(["Shop"]);
    expect((await profiles.getPublicProfile(second.slug))?.blocks).toHaveLength(1);

    // Someone else's page id, or a page id under the wrong owner, changes nothing.
    const forged = { userId: b.id, profileId: second.id };
    await profiles.updateProfileDetails(forged, { displayName: "Hijacked", bio: "" });
    await profiles.setPublished(forged, false);
    await expect(
      profiles.addLink(forged, { title: "x", url: "https://evil.example/" }, 50),
    ).rejects.toThrow();
    expect(await profiles.reorderLinks(forged, [added.id])).toBe(false);
    expect(await profiles.setAvatar(forged, "avatars/x.webp")).toBeNull();
    const [row] = await db().select().from(profile).where(eq(profile.id, second.id));
    expect(row.displayName).toBe("Renamed");
    expect(row.published).toBe(true);
    expect(row.avatarKey).toBeNull();
    // A preferred page that isn't yours falls back to your first page.
    expect((await profiles.getOwnProfile(b.id, second.id))?.userId).toBe(b.id);
  });

  it("deletes a page with its blocks, but never the last one", async () => {
    const [, second] = await profiles.listOwnPages(a.id);
    expect(await profiles.deletePage({ userId: b.id, profileId: second.id })).toBeNull();
    expect(await profiles.deletePage({ userId: a.id, profileId: second.id })).toBe(second.slug);
    expect(await db().select().from(block).where(eq(block.profileId, second.id))).toHaveLength(0);
    expect(await profiles.isSlugTaken(second.slug)).toBe(false);

    const [only] = await profiles.listOwnPages(b.id);
    expect(await profiles.deletePage({ userId: b.id, profileId: only.id })).toBeNull();
  });
});
