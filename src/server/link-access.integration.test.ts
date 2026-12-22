import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("link access controls", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { block, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const access = await import("./link-access");
  const { exportUserData } = await import("./export");
  const run = Date.now().toString(36);
  const a = { id: `test-lnk-a-${run}`, username: `lnk_a_${run}` };
  const b = { id: `test-lnk-b-${run}`, username: `lnk_b_${run}` };
  const input = (over: Partial<Parameters<typeof access.applyLinkAccess>[1]> = {}) => ({
    lock: "none" as const,
    password: "",
    maxClicks: null,
    resetClicks: false,
    code: "",
    utm: null,
    ...over,
  });
  let linkA = "";
  let linkB = "";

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
      await profiles.createProfileForUser({ userId: u.id, username: u.username, displayName: "L" });
      await profiles.setPublished((await profiles.firstPage(u.id))!, true);
    }
    const ra = await profiles.addLink(
      (await profiles.firstPage(a.id))!,
      { title: "Shop", url: "https://shop.example/" },
      50,
    );
    const rb = await profiles.addLink(
      (await profiles.firstPage(b.id))!,
      { title: "Other", url: "https://other.example/" },
      50,
    );
    if (!ra.ok || !rb.ok) throw new Error("setup");
    linkA = ra.id;
    linkB = rb.id;
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [a.id, b.id]));
  });

  it("hashes passwords, keeps them on a blank save, and verifies", async () => {
    const missing = await access.applyLinkAccess({}, input({ lock: "password" }));
    expect(missing).toEqual(expect.objectContaining({ ok: false, field: "password" }));

    const first = await access.applyLinkAccess(
      {},
      input({ lock: "password", password: "open sesame" }),
    );
    if (!first.ok) throw new Error(first.error);
    expect(JSON.stringify(first.data)).not.toContain("open sesame");
    const kept = await access.applyLinkAccess(first.data, input({ lock: "password" }));
    if (!kept.ok) throw new Error(kept.error);
    expect(kept.data.lock).toEqual(first.data.lock);
    expect(await access.verifyLinkPassword(kept.data, "open sesame")).toBe(true);
    expect(await access.verifyLinkPassword(kept.data, "open sesame ")).toBe(false);
    expect(await access.verifyLinkPassword({}, "")).toBe(false);

    const opened = await access.applyLinkAccess(kept.data, input());
    if (!opened.ok) throw new Error(opened.error);
    expect(opened.data.lock).toBeUndefined();
  });

  it("hides a locked link's address on the public page, and the hash from exports", async () => {
    const next = await access.applyLinkAccess(
      {},
      input({ lock: "password", password: "hunter22" }),
    );
    if (!next.ok) throw new Error(next.error);
    expect(await profiles.setOwnLinkData(a.id, linkA, next.data)).toBe(true);
    const page = (await profiles.getPublicProfile(a.username))!;
    const link = page.blocks.find((x) => x.id === linkA)!;
    expect(link.url).toBeNull();
    expect(link.data).toEqual({ lock: "password", icon: { kind: "auto" } });
    const exported = JSON.stringify(await exportUserData(a.id));
    expect(exported).not.toContain((next.data.lock as { hash: string }).hash);
    // The redirect still knows where it goes.
    expect((await profiles.getLinkTarget(linkA))?.url).toBe("https://shop.example/");
    await profiles.setOwnLinkData(a.id, linkA, {});
  });

  it("counts clicks atomically and retires the link at its limit", async () => {
    const next = await access.applyLinkAccess({}, input({ maxClicks: 3 }));
    if (!next.ok) throw new Error(next.error);
    await profiles.setOwnLinkData(a.id, linkA, next.data);
    const claims = await Promise.all(Array.from({ length: 5 }, () => access.claimClick(linkA)));
    expect(claims.filter(Boolean)).toHaveLength(3);
    const page = (await profiles.getPublicProfile(a.username))!;
    expect(page.blocks.some((x) => x.id === linkA)).toBe(false);

    const stored = (await profiles.getOwnLinkData(a.id, linkA))!;
    expect(stored.clicks).toBe(3);
    const reset = await access.applyLinkAccess(stored, input({ maxClicks: 3, resetClicks: true }));
    if (!reset.ok) throw new Error(reset.error);
    expect(reset.data.clicks).toBe(0);
    const raised = await access.applyLinkAccess(stored, input({ maxClicks: 10 }));
    if (!raised.ok) throw new Error(raised.error);
    expect(raised.data.clicks).toBe(3);
    await profiles.setOwnLinkData(a.id, linkA, {});
    expect(await access.claimClick(linkA)).toBe(false);
  });

  it("keeps short codes unique across accounts, case-insensitively", async () => {
    const code = `t${run}`.slice(0, 20);
    expect(await profiles.setOwnLinkData(a.id, linkA, { code })).toBe(true);
    expect(await access.blockIdForCode(code.toUpperCase())).toBe(linkA);
    expect(await profiles.setOwnLinkData(b.id, linkB, { code })).toBe(false);
    // Someone else's link can't be changed at all.
    await profiles.setOwnLinkData(b.id, linkA, { code: "stolen" });
    const [row] = await db().select({ data: block.data }).from(block).where(eq(block.id, linkA));
    expect(row.data).toEqual({ code });
    await profiles.setOwnLinkData(a.id, linkA, {});
    expect(await access.blockIdForCode(code)).toBeNull();
  });

  it("limits password attempts per visitor and link", async () => {
    const ip = `198.51.100.${run.length}`;
    const attempt = (id: string, human = false) =>
      access.passwordTry("unlock", ip, id, async () => human);
    expect(await attempt(linkB)).toEqual({ ok: true, askNext: false });
    expect(await attempt(linkB)).toEqual({ ok: true, askNext: false });
    expect(await attempt(linkB)).toEqual({ ok: true, askNext: true });
    // From the fourth on, only with the bot check; being refused doesn't use up a try.
    for (let i = 0; i < 9; i++)
      expect(await attempt(linkB)).toEqual({ ok: false, reason: "check" });
    for (let i = 0; i < 5; i++) expect(await attempt(linkB, true)).toMatchObject({ ok: true });
    expect(await attempt(linkB, true)).toEqual({ ok: false, reason: "limit" });
    expect(await attempt(linkA)).toMatchObject({ ok: true });
  });
});
