import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("saved themes and share cards", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { savedTheme, user } = await import("@/db/schema");
  const themes = await import("./themes");
  const profiles = await import("./profiles");
  const media = await import("./media");
  const share = await import("./share-image");
  const { exportUserData } = await import("./export");
  const { SAVED_THEMES_MAX } = await import("@/lib/theme-file");
  const { TEMPLATES } = await import("@/lib/themes");
  const run = Date.now().toString(36);
  const a = { id: `test-thm-a-${run}`, username: `thm_a_${run}` };
  const b = { id: `test-thm-b-${run}`, username: `thm_b_${run}` };
  const neon = TEMPLATES.find((t) => t.id === "neon")!.full;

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
      await profiles.createProfileForUser({ userId: u.id, username: u.username, displayName: "T" });
    }
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [a.id, b.id]));
  });

  it("saves, duplicates, renames and deletes, only for the owner", async () => {
    const res = await themes.addSavedTheme(a.id, "Night drive", neon);
    if (!res.ok) throw new Error(res.error);
    const copy = await themes.duplicateSavedTheme(a.id, res.id);
    expect(copy.ok).toBe(true);
    let list = await themes.listSavedThemes(a.id);
    expect(list.map((t) => t.name).sort()).toEqual(["Night drive", "Night drive copy"]);
    expect(list[0].theme).toEqual(neon);

    // Another user can't see, change, copy or delete it.
    expect(await themes.listSavedThemes(b.id)).toEqual([]);
    expect(await themes.updateSavedTheme(b.id, res.id, { name: "Mine now" })).toBe(false);
    expect((await themes.duplicateSavedTheme(b.id, res.id)).ok).toBe(false);
    await themes.deleteSavedTheme(b.id, res.id);
    expect(await themes.getSavedTheme(a.id, res.id)).not.toBeNull();

    expect(await themes.updateSavedTheme(a.id, res.id, { name: "Renamed" })).toBe(true);
    await themes.deleteSavedTheme(a.id, res.id);
    list = await themes.listSavedThemes(a.id);
    expect(list.map((t) => t.name)).toEqual(["Night drive copy"]);
  });

  it(`stops at ${SAVED_THEMES_MAX} themes`, async () => {
    await db().delete(savedTheme).where(eq(savedTheme.userId, b.id));
    await db()
      .insert(savedTheme)
      .values(
        Array.from({ length: SAVED_THEMES_MAX }, (_, i) => ({
          userId: b.id,
          name: `t${i}`,
          theme: neon,
        })),
      );
    expect(await themes.addSavedTheme(b.id, "one more", neon)).toMatchObject({ ok: false });
  });

  it("keeps files that only a saved theme uses, and exports saved themes", async () => {
    const key = media.newMediaKey("bg", "webp");
    await themes.addSavedTheme(a.id, "With background", {
      ...neon,
      background: { type: "media", key, dim: 35, blur: 0 },
    });
    expect((await media.referencedMedia(a.id)).has(key)).toBe(true);
    const data = await exportUserData(a.id);
    expect(data.savedThemes.map((t) => t.name)).toContain("With background");
  });

  it("stores, serves and removes share cards", async () => {
    const p = (await profiles.getOwnProfile(a.id))!;
    expect(await profiles.getPublicProfileId(a.username)).toBeNull(); // still a draft
    await profiles.setPublished((await profiles.firstPage(a.id))!, true);
    expect(await profiles.getPublicProfileId(a.username.toUpperCase())).toBe(p.id);

    await share.putShareImage(p.id, new Uint8Array([0xff, 0xd8, 0xff]), "0123456789abcdef");
    expect(await share.getShareImageHash(p.id)).toBe("0123456789abcdef");
    expect((await share.getShareImage(p.id))?.byteLength).toBe(3);
    expect(await share.getShareImage("../../etc/passwd")).toBeNull();

    await share.deleteShareImages(a.id);
    expect(await share.getShareImage(p.id)).toBeNull();
    expect(await share.getShareImageHash(p.id)).toBeNull();
  });
});
