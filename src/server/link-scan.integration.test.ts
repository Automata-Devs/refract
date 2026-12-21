import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("link scanner", { timeout: 30_000 }, async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { block, modAction, profile, report, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const admin = await import("./admin");
  const enforcement = await import("./enforcement");
  const scan = await import("./link-scan");
  const { isListed } = await import("./automod");
  const run = Date.now().toString(36);
  const member = { id: `test-scan-m-${run}`, username: `scanm_${run}`, role: null };
  const owner = { id: `test-scan-o-${run}`, username: `scano_${run}`, role: "owner" };
  const people = [member, owner];
  const pages: Record<string, string> = {};

  /** A small internet: where each address redirects to, or the page it shows. */
  const web: Record<string, { to?: string; html?: string }> = {
    "https://fine.example/": { html: "<title>My shop</title>" },
    "https://bit.ly/good": { to: "https://fine.example/" },
    "https://hop.example/": { to: "https://bit.ly/bad" },
    "https://bit.ly/bad": { to: "https://dlscord.com/gift" },
    "https://meta.example/": {
      html: `<meta http-equiv="refresh" content="0;url=https://dlscord.com/x">`,
    },
    "https://fake.example/": {
      html: `<title>PayPal: log in</title><input type="password">`,
    },
    "https://loop.example/": { to: "https://loop.example/" },
  };
  const opened: string[] = [];
  const internet = async (url: string) => {
    opened.push(url);
    const page = web[url];
    if (!page) throw new Error("unreachable");
    return page.to
      ? new Response(null, { status: 302, headers: { Location: page.to } })
      : new Response(page.html, { headers: { "Content-Type": "text/html" } });
  };

  const add = async (who: typeof member | typeof owner, url: string) => {
    const [row] = await db()
      .insert(block)
      .values({ profileId: pages[who.id]!, type: "link", title: "Test", url, position: 0 })
      .returning({ id: block.id });
    return row!.id;
  };
  const get = async (id: string) => (await db().select().from(block).where(eq(block.id, id)))[0]!;
  const notes = (id: string) =>
    db()
      .select()
      .from(modAction)
      .where(eq(modAction.userId, member.id))
      .then((r) => r.filter((a) => a.content.blockId === id));
  const reports = (id: string) =>
    db()
      .select()
      .from(report)
      .where(and(eq(report.blockId, id), eq(report.source, "auto")));

  beforeAll(async () => {
    scan.useFetchForTests(internet);
    for (const u of people) {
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
      const [p] = await db().select().from(profile).where(eq(profile.userId, u.id));
      pages[u.id] = p!.id;
    }
  });
  afterAll(async () => {
    scan.useFetchForTests(null);
    const ids = people.map((p) => p.id);
    await db().delete(report).where(inArray(report.subjectUserId, ids));
    await db().delete(user).where(inArray(user.id, ids));
  });

  it("follows redirects and judges where they end", async () => {
    expect((await scan.scanUrl("https://fine.example/")).verdict).toBe("clean");
    // A shortener is fine once we know where it goes.
    expect((await scan.scanUrl("https://bit.ly/good")).verdict).toBe("clean");
    expect(await scan.scanUrl("https://hop.example/")).toMatchObject({
      verdict: "bad",
      chain: ["https://hop.example/", "https://bit.ly/bad", "https://dlscord.com/gift"],
    });
    expect((await scan.scanUrl("https://meta.example/")).verdict).toBe("bad");
    expect((await scan.scanUrl("https://loop.example/")).verdict).toBe("clean");
    expect((await scan.scanUrl("https://down.example/")).verdict).toBe("clean");
  });

  it("only opens public web addresses", async () => {
    for (const u of [
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://localhost/",
      "https://db.internal/",
      "https://a.example:8443/",
      "https://me:pw@a.example/",
      "ftp://a.example/",
      "http://2130706433/",
    ])
      expect(scan.canOpen(u), u).toBe(false);
    opened.length = 0;
    web["https://sneaky.example/"] = { to: "http://169.254.169.254/latest" };
    await scan.scanUrl("https://sneaky.example/");
    expect(opened).toEqual(["https://sneaky.example/"]);
  });

  it("marks clean links as checked", async () => {
    const id = await add(member, "https://fine.example/");
    const before = await get(id);
    expect(await scan.scanBlock(id)).toBe("clean");
    const b = await get(id);
    expect(b.safety).toBe("safe");
    expect(b.safetyCheckedAt).not.toBeNull();
    expect(b.updatedAt).toEqual(before.updatedAt);
  });

  it("disables a dangerous link with an appealable note, and respects a reversal", async () => {
    const id = await add(member, "https://hop.example/");
    expect(await scan.scanBlock(id)).toBe("disabled");
    expect((await get(id)).safety).toBe("flagged");
    const [note] = await notes(id);
    expect(note).toMatchObject({ kind: "note", source: "auto", acknowledgedAt: null });
    expect(await enforcement.strikeCount(member.id)).toBe(0);
    // Staff overturn it: the link comes back and the next scan leaves it alone.
    await enforcement.reverse(owner.id, note!.id, "Fine after all");
    expect((await get(id)).safety).toBe("unchecked");
    expect(await scan.scanBlock(id)).toBe("cleared");
    expect(await notes(id)).toHaveLength(1);
  });

  it("leaves a link staff re-enabled alone, until its address changes", async () => {
    const id = await add(member, "https://meta.example/");
    expect(await scan.scanBlock(id)).toBe("disabled");
    await admin.setLinkSafety(owner.id, id, "safe", "Checked by hand");
    expect(await scan.scanBlock(id)).toBe("cleared");
    await db().update(block).set({ url: "https://hop.example/" }).where(eq(block.id, id));
    expect(await scan.scanBlock(id)).toBe("disabled");
  });

  it("files doubtful links once, and not again after they're dismissed", async () => {
    const id = await add(member, "https://fake.example/");
    expect(await scan.scanBlock(id)).toBe("queued");
    expect(await scan.scanBlock(id)).toBe("queued");
    expect(await reports(id)).toMatchObject([{ autoRule: "link.page_login", status: "open" }]);
    await db().update(report).set({ status: "dismissed" }).where(eq(report.blockId, id));
    expect(await scan.scanBlock(id)).toBe("cleared");
    expect(await reports(id)).toHaveLength(1);
  });

  it("asks a person about the owner's own link instead of disabling it", async () => {
    const id = await add(owner, "https://hop.example/");
    expect(await scan.scanBlock(id)).toBe("queued");
    expect((await get(id)).safety).toBe("unchecked");
    expect(await reports(id)).toMatchObject([{ priority: 1 }]);
  });

  it("reads the threat list's answers", () => {
    const listed = { Answer: [{ data: "0.0.0.0" }], Comment: ["EDE(16): Censored"] };
    expect(isListed(listed)).toBe(true);
    expect(isListed({ Answer: [{ data: "104.21.27.18" }] })).toBe(false);
    expect(isListed({ Answer: [{ data: "0.0.0.0" }] })).toBe(false);
    expect(isListed(null)).toBe(false);
  });
});
