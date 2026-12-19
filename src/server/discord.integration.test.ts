import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Interaction } from "@/lib/discord";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("Discord app", async () => {
  const { db } = await import("@/db");
  const { account, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const discord = await import("./discord");
  const run = Date.now().toString(36);
  const linked = {
    id: `test-dlinked-${run}`,
    username: `dlinked_${run}`,
    discord: `9${Date.now()}01`,
  };
  const shy = { id: `test-dshy-${run}`, username: `dshy_${run}`, discord: `9${Date.now()}02` };
  const stranger = `9${Date.now()}03`;

  const command = (name: string, invoker: string, options: Record<string, string> = {}) =>
    ({
      type: 2,
      member: { user: { id: invoker } },
      data: {
        name,
        options: Object.entries(options).map(([k, v]) => ({
          name: k,
          type: k === "user" ? 6 : 3,
          value: v,
        })),
      },
    }) satisfies Interaction;

  beforeAll(async () => {
    for (const u of [linked, shy]) {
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
      const page = (await profiles.firstPage(u.id))!;
      await profiles.setPublished(page, true);
      await profiles.addLink(page, { title: "Site", url: "https://example.com/" }, 50);
      await db()
        .insert(account)
        .values({
          id: `acc-${u.id}`,
          accountId: u.discord,
          providerId: "discord",
          userId: u.id,
          updatedAt: new Date(),
        });
    }
    await discord.setShowDiscord(linked.id, true);
  });

  afterAll(async () => {
    await db()
      .delete(user)
      .where(inArray(user.id, [linked.id, shy.id]));
  });

  it("finds the Refract account a Discord user linked", async () => {
    expect((await discord.refractUserFor(linked.discord))?.id).toBe(linked.id);
    expect(await discord.refractUserFor(stranger)).toBeNull();
    expect(await discord.linkedDiscordId(shy.id)).toBe(shy.discord);
    const conn = await discord.discordConnection(linked.id);
    expect(conn).toEqual({ accountId: `acc-${linked.id}`, shown: true });
  });

  it("shows a page by username, and the linked Discord only when chosen", async () => {
    const card = await discord.profileCard(linked.username);
    expect(card).toMatchObject({ slug: linked.username, links: 1, discordId: linked.discord });
    expect((await discord.profileCard(shy.username))?.discordId).toBeNull();
    const page = await profiles.getPublicProfile(shy.username);
    expect(page?.discord).toBeNull();

    const msg = (await discord.answerCommand(
      command("profile", stranger, { username: `@${linked.username}` }),
    )) as {
      embeds: { url: string }[];
    };
    expect(msg.embeds[0].url).toMatch(new RegExp(`/${linked.username}$`));
    const missing = (await discord.answerCommand(
      command("profile", stranger, { username: "nobody-here-x" }),
    )) as {
      content: string;
      flags: number;
    };
    expect(missing.content).toContain("no public Refract page");
    expect(missing.flags).toBe(64);
  });

  it("/profile with no username shows your own page, or asks you to link", async () => {
    const mine = (await discord.answerCommand(command("profile", shy.discord))) as {
      embeds?: unknown[];
    };
    expect(mine.embeds).toHaveLength(1);
    const none = (await discord.answerCommand(command("profile", stranger))) as { content: string };
    expect(none.content).toContain("isn't linked");
  });

  it("/profile @someone only works when they show their Discord", async () => {
    const shown = (await discord.answerCommand(
      command("profile", stranger, { user: linked.discord }),
    )) as {
      embeds?: unknown[];
    };
    expect(shown.embeds).toHaveLength(1);
    const hidden = (await discord.answerCommand(
      command("profile", stranger, { user: shy.discord }),
    )) as {
      content: string;
      embeds?: unknown;
    };
    expect(hidden.embeds).toBeUndefined();
    expect(hidden.content).toContain("hasn't linked");
  });

  it("/link says whether you're linked, privately", async () => {
    const yes = (await discord.answerCommand(command("link", linked.discord))) as {
      content: string;
      flags: number;
    };
    expect(yes.content).toContain(`@${linked.username}`);
    expect(yes.flags).toBe(64);
    const no = (await discord.answerCommand(command("link", stranger))) as { content: string };
    expect(no.content).toContain("Link your Discord");
  });
});
