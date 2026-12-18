import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

/** Uploaded files: who may use them, and when unused ones are cleaned up. */
describe.skipIf(!hasDb)("uploaded media", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const media = await import("./media");
  const { audit } = await import("./audit");
  const { contentBlockSchema, toBlockRow } = await import("@/lib/validation/blocks");
  const run = Date.now().toString(36);
  const alice = { id: `test-malice-${run}`, username: `malice_${run}` };
  const bob = { id: `test-mbob-${run}`, username: `mbob_${run}` };
  const upload = async (userId: string) => {
    const key = media.newMediaKey("im", "webp");
    await media.putMedia(key, new Uint8Array([1, 2, 3]));
    await audit(userId, "media.upload", { type: "media", id: key }, { bytes: 3 });
    return key;
  };
  const imageRow = (key: string) =>
    toBlockRow(contentBlockSchema.parse({ type: "image", key, alt: "test" }));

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
  });

  afterAll(async () => {
    for (const u of [alice, bob]) {
      for (const key of await media.mediaKeysOf(u.id)) await media.deleteMedia(key);
    }
    await db()
      .delete(user)
      .where(inArray(user.id, [alice.id, bob.id]));
  });

  it("lets only the uploader use a file", async () => {
    const key = await upload(alice.id);
    expect(await media.ownsMedia(alice.id, [key])).toBe(true);
    expect(await media.ownsMedia(bob.id, [key])).toBe(false);
    expect(await media.ownsMedia(alice.id, [key, media.newMediaKey("im", "webp")])).toBe(false);
  });

  it("finds keys in themes and block data", () => {
    const key = media.newMediaKey("bg", "mp4");
    expect(media.keysIn({ background: { type: "media", key }, x: [{ key }] })).toEqual([key, key]);
    expect(media.keysIn({ key: "im-not-a-key.webp" })).toEqual([]);
  });

  it("keeps files a page shows and deletes them once nothing does", async () => {
    const key = await upload(alice.id);
    const added = await profiles.addContent(
      (await profiles.firstPage(alice.id))!,
      imageRow(key),
      50,
    );
    expect(added.ok).toBe(true);
    expect(await media.referencedMedia(alice.id)).toContain(key);

    await media.collectUnusedMedia(alice.id, 0);
    expect(await media.getMedia(key)).not.toBeNull();

    await profiles.deleteLink(alice.id, added.ok ? added.id : "");
    await media.collectUnusedMedia(alice.id, 0);
    expect(await media.getMedia(key)).toBeNull();
    expect(await media.ownsMedia(alice.id, [key])).toBe(false);
  });

  it("keeps recent uploads that an unsaved draft may still use", async () => {
    const key = await upload(alice.id);
    await media.collectUnusedMedia(alice.id);
    expect(await media.getMedia(key)).not.toBeNull();
  });

  it("stops another user from editing a content block", async () => {
    const key = await upload(alice.id);
    const added = await profiles.addContent(
      (await profiles.firstPage(alice.id))!,
      imageRow(key),
      50,
    );
    if (!added.ok) throw new Error(added.error);
    const bobKey = await upload(bob.id);
    expect(await profiles.updateContent(bob.id, added.id, imageRow(bobKey))).toBe(false);
    // Nor can the owner change a block's type through an update.
    const asText = toBlockRow(contentBlockSchema.parse({ type: "text", body: "hi" }));
    expect(await profiles.updateContent(alice.id, added.id, asText)).toBe(false);
    const own = await profiles.getOwnProfile(alice.id);
    expect(own?.blocks.find((b) => b.id === added.id)?.data).toMatchObject({ key });
  });
});
