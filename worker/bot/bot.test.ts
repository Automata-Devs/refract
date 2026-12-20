// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bot } from "./bot";

/**
 * The bot's real flows (worker/bot) against a fake Discord: SQLite stands in for the Durable
 * Object's storage and every Discord API call is recorded.
 */

const G = "100000000000000001";
const LOG = "200000000000000001";
const GENERAL = "200000000000000002";
const CATEGORY = "200000000000000003";
const ROLE = {
  mod: "300000000000000001",
  member: "300000000000000002",
  bot: "300000000000000003",
  staff: "300000000000000004",
  admin: "300000000000000005",
};
const USER = {
  mod: "400000000000000001",
  target: "400000000000000002",
  admin: "400000000000000003",
  bot: "400000000000000009",
};

type Call = { method: string; path: string; body: unknown };

function fakeSql(db: DatabaseSync) {
  return {
    exec(query: string, ...args: unknown[]) {
      const statements = query.split(";").filter((s) => s.trim());
      if (statements.length > 1) {
        db.exec(query);
        return { toArray: () => [] };
      }
      const rows = db.prepare(query).all(...(args as (string | number | null)[]));
      return { toArray: () => rows };
    },
  };
}

function setup(env: Record<string, unknown> = {}) {
  const db = new DatabaseSync(":memory:");
  const kv = new Map<string, unknown>();
  const pending: Promise<unknown>[] = [];
  const ctx = {
    storage: {
      sql: fakeSql(db),
      get: async (k: string) => kv.get(k),
      put: async (k: string, v: unknown) => void kv.set(k, structuredClone(v)),
      delete: async (k: string) => kv.delete(k),
    },
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
  };
  const bot = new Bot(ctx as never, { DISCORD_BOT_TOKEN: "token", ...env } as never);
  const settle = async () => {
    while (pending.length) await pending.shift();
  };
  return { bot, settle, kv };
}

let calls: Call[] = [];
let messageId = 0;
let pictureFetches: string[] = [];

/**
 * A fake Workers AI: Llama Guard flags text with "hateword", and the vision model reads the
 * picture's URL back from the data URL: "nsfw" is unsafe, "maybe" unsure, the rest safe.
 */
function fakeAi() {
  const runs: string[] = [];
  return {
    runs,
    run: vi.fn(async (model: string, input: { messages: { content: unknown }[] }) => {
      runs.push(model);
      const content = input.messages[0].content;
      if (typeof content === "string")
        return { response: content.includes("hateword") ? "unsafe\nS10" : "safe" };
      const url = (content as { image_url?: { url: string } }[]).find((c) => c.image_url)!
        .image_url!.url;
      const seen = atob(url.split(",")[1]);
      const verdict = seen.includes("nsfw") ? "unsafe" : seen.includes("maybe") ? "unsure" : "safe";
      return { response: { verdict, category: verdict === "safe" ? "none" : "sexual" } };
    }),
  };
}

beforeEach(() => {
  calls = [];
  pictureFetches = [];
  messageId = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      // Pictures: the "image" is the URL itself, so the fake vision model can read it back.
      if (
        /discordapp\.(net|com)\/(attachments|stickers|avatars|banners|guilds)|images-ext/.test(url)
      ) {
        pictureFetches.push(url);
        if (url.includes("noconvert") && url.includes("format=jpeg"))
          return new Response("unsupported", { status: 415 });
        return new Response(new TextEncoder().encode(url), {
          status: 200,
          headers: { "content-type": url.includes("format=webp") ? "image/webp" : "image/jpeg" },
        });
      }
      const path = url.replace("https://discord.com/api/v10", "");
      const method = init.method ?? "GET";
      let body: unknown = init.body;
      if (typeof body === "string") body = JSON.parse(body);
      else if (body instanceof FormData) body = JSON.parse(String(body.get("payload_json")));
      calls.push({ method, path, body });
      const json = (data: unknown) =>
        new Response(JSON.stringify(data), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      if (method === "POST" && path === "/users/@me/channels") return json({ id: "dm1" });
      if (method === "POST" && /^\/channels\/\d+\/messages$/.test(path))
        return json({
          id: `5000000000000000${String(++messageId).padStart(2, "0")}`,
          channel_id: path.split("/")[2],
        });
      if (method === "POST" && path === `/guilds/${G}/channels`)
        return json({ id: "600000000000000001" });
      if (method === "GET" && path.startsWith("/channels/600000000000000001/messages"))
        return json([
          {
            id: "2",
            channel_id: "6",
            author: { id: USER.target, username: "target" },
            content: "thanks!",
            timestamp: "2026-12-19T10:01:00Z",
          },
          {
            id: "1",
            channel_id: "6",
            author: { id: USER.target, username: "target" },
            content: "help me",
            timestamp: "2026-12-19T10:00:00Z",
            attachments: [{ url: "https://cdn/x.png", filename: "x.png" }],
          },
        ]);
      if (method === "GET" && path === `/guilds/${G}/auto-moderation/rules`) return json([]);
      if (method === "GET" && path.startsWith(`/channels/${GENERAL}/messages/`))
        return json({
          id: path.split("/").at(-1),
          channel_id: GENERAL,
          author: { id: USER.target, username: "target" },
          content: "look",
        });
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

const user = (id: string, username: string) => ({ id, username, discriminator: "0", avatar: null });

async function ready(bot: Bot) {
  await bot.onReady(USER.bot, "app1");
  await bot.onDispatch("GUILD_CREATE", {
    id: G,
    name: "Refract",
    icon: null,
    owner_id: "999",
    member_count: 10,
    roles: [
      { id: G, name: "@everyone", color: 0, position: 0, permissions: "0", managed: false },
      { id: ROLE.member, name: "Member", color: 0, position: 1, permissions: "0", managed: false },
      { id: ROLE.staff, name: "Staff", color: 0, position: 4, permissions: "0", managed: false },
      { id: ROLE.mod, name: "Mod", color: 0, position: 5, permissions: "8192", managed: false },
      { id: ROLE.admin, name: "Admin", color: 0, position: 8, permissions: "8", managed: false },
      { id: ROLE.bot, name: "Refract", color: 0, position: 10, permissions: "8", managed: true },
    ],
    channels: [
      { id: LOG, name: "mod-log", type: 0 },
      { id: GENERAL, name: "general", type: 0 },
      { id: CATEGORY, name: "Tickets", type: 4 },
    ],
    members: [
      { user: user(USER.bot, "Refract"), roles: [ROLE.bot] },
      {
        user: user(USER.target, "target"),
        roles: [ROLE.member],
        joined_at: "2026-01-01T00:00:00Z",
      },
    ],
  });
}

let ids = 0;
function command(
  name: string,
  options: unknown[] = [],
  opts: {
    invoker?: string;
    roles?: string[];
    resolved?: unknown;
    channel?: string;
    perms?: string;
  } = {},
) {
  return {
    id: String(++ids),
    type: 2,
    token: `tok${ids}`,
    application_id: "app1",
    guild_id: G,
    channel_id: opts.channel ?? GENERAL,
    member: {
      user: user(opts.invoker ?? USER.mod, "mod"),
      roles: opts.roles ?? [ROLE.mod],
      permissions: opts.perms ?? "1099511627782",
    },
    data: { name, options, resolved: opts.resolved },
  };
}

const targetResolved = {
  users: { [USER.target]: user(USER.target, "target") },
  members: { [USER.target]: { roles: [ROLE.member] } },
};

const posts = (channel: string) =>
  calls.filter((c) => c.method === "POST" && c.path === `/channels/${channel}/messages`);
const edits = () =>
  calls.filter((c) => c.method === "PATCH" && c.path.includes("/messages/@original"));

describe("the Refract bot", () => {
  it("adopts its server and registers the server commands there", async () => {
    const { bot, kv } = setup();
    await ready(bot);
    expect(bot.config.guildId).toBe(G);
    expect(
      calls.some((c) => c.method === "PUT" && c.path === `/applications/app1/guilds/${G}/commands`),
    ).toBe(true);
    expect(kv.get("serverCommands")).toBeTruthy();
    // Unchanged commands aren't sent again.
    calls = [];
    await bot.syncServerCommands();
    expect(calls).toHaveLength(0);
  });

  it("keeps a console of what it did and what went wrong", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("moderation", { logChannel: LOG, dmMembers: false, warnLimit: 0 });
    await bot.interaction(
      command(
        "warn",
        [
          { name: "user", type: 6, value: USER.target },
          { name: "reason", type: 3, value: "Spamming" },
        ],
        { resolved: targetResolved },
      ) as never,
    );
    await settle();
    bot.report("timers", new Error("boom"));
    const lines = bot.store.lines();
    const text = lines.map((l) => `${l.level} [${l.source}] ${l.message}`);
    expect(text).toContain("error [timers] boom");
    expect(text.some((t) => t.startsWith("info [commands] /warn used by"))).toBe(true);
    expect(text.some((t) => /^info \[moderation\] Case #1: warn/.test(t))).toBe(true);
    expect(text).toContain("info [settings] Saved the moderation settings");
    expect(text.some((t) => t.startsWith("info [gateway] Connected to the server"))).toBe(true);
    // Newest first; `after` and `before` page through them.
    expect(lines[0].message).toBe("boom");
    const mid = lines[2].id;
    expect(bot.store.lines({ after: mid }).map((l) => l.id)).toEqual([lines[0].id, lines[1].id]);
    expect(bot.store.lines({ before: mid }).every((l) => l.id < mid)).toBe(true);
    // Old lines are pruned, and it can be cleared.
    bot.store.addLine({
      at: Date.now() - 15 * 86_400_000,
      level: "info",
      source: "x",
      message: "old",
    });
    bot.store.pruneLines(Date.now());
    expect(bot.store.lines().some((l) => l.message === "old")).toBe(false);
    bot.store.clearLines();
    expect(bot.store.lines()).toEqual([]);
  });

  it("refuses to work in other servers", async () => {
    const { bot } = setup();
    await ready(bot);
    const res = await bot.interaction({
      ...command("serverinfo"),
      guild_id: "123456789012345678",
    } as never);
    expect(JSON.stringify(res)).toContain("only works in the Refract server");
  });

  it("warns, records a case, tells the member and escalates to a timeout", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("moderation", {
      logChannel: LOG,
      dmMembers: true,
      warnLimit: 2,
      warnTimeoutMinutes: 30,
    });
    const warn = () =>
      bot.interaction(
        command(
          "warn",
          [
            { name: "user", type: 6, value: USER.target },
            { name: "reason", type: 3, value: "Spamming" },
          ],
          { resolved: targetResolved },
        ) as never,
      );
    expect((await warn()).type).toBe(5);
    await settle();
    expect(bot.store.activeWarnings(USER.target)).toBe(1);
    expect(posts("dm1")).toHaveLength(1);
    expect(JSON.stringify(posts(LOG)[0].body)).toContain("Case #1 · Warning");
    expect(JSON.stringify(edits().at(-1)?.body)).toContain("1 active warning");

    await warn();
    await settle();
    const timeout = calls.find(
      (c) => c.method === "PATCH" && c.path === `/guilds/${G}/members/${USER.target}`,
    );
    expect(timeout?.body).toHaveProperty("communication_disabled_until");
    expect(JSON.stringify(edits().at(-1)?.body)).toContain("timed out for 30 minutes");
    expect(bot.store.casesFor(USER.target).map((c) => c.kind)).toEqual(["timeout", "warn", "warn"]);
  });

  it("won't let a moderator act on someone above them", async () => {
    const { bot } = setup();
    await ready(bot);
    const res = await bot.interaction(
      command("ban", [{ name: "user", type: 6, value: USER.admin }], {
        resolved: {
          users: { [USER.admin]: user(USER.admin, "boss") },
          members: { [USER.admin]: { roles: [ROLE.admin] } },
        },
      }) as never,
    );
    expect(JSON.stringify(res)).toContain("highest role needs to be above");
    expect(calls.some((c) => c.path.includes("/bans/"))).toBe(false);
  });

  it("bans with a DM first, then the ban", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("moderation", { logChannel: LOG });
    await bot.interaction(
      command(
        "ban",
        [
          { name: "user", type: 6, value: USER.target },
          { name: "reason", type: 3, value: "Raiding" },
        ],
        { resolved: targetResolved },
      ) as never,
    );
    await settle();
    const dm = calls.findIndex((c) => c.path === "/channels/dm1/messages");
    const ban = calls.findIndex(
      (c) => c.method === "PUT" && c.path === `/guilds/${G}/bans/${USER.target}`,
    );
    expect(dm).toBeGreaterThan(-1);
    expect(ban).toBeGreaterThan(dm);
    expect(posts("dm1")).toHaveLength(1);
  });

  it("logs deleted and edited messages from its copies", async () => {
    const { bot } = setup();
    await ready(bot);
    await bot.saveSection("logs", { channel: LOG });
    const msg = {
      id: "700000000000000001",
      channel_id: GENERAL,
      guild_id: G,
      author: user(USER.target, "target"),
      member: { roles: [ROLE.member] },
      content: "first",
      timestamp: new Date().toISOString(),
    };
    await bot.onDispatch("MESSAGE_CREATE", msg);
    await bot.onDispatch("MESSAGE_UPDATE", {
      id: msg.id,
      channel_id: GENERAL,
      guild_id: G,
      author: msg.author,
      content: "second",
    });
    expect(JSON.stringify(posts(LOG).at(-1)?.body)).toMatch(/first.*second/);
    await bot.onDispatch("MESSAGE_DELETE", { id: msg.id, channel_id: GENERAL, guild_id: G });
    expect(JSON.stringify(posts(LOG).at(-1)?.body)).toContain("second");
    expect(bot.store.message(msg.id)).toBeNull();
    await bot.onDispatch("GUILD_MEMBER_UPDATE", {
      guild_id: G,
      user: user(USER.target, "target"),
      roles: [ROLE.member, ROLE.staff],
      nick: "T",
    });
    expect(JSON.stringify(posts(LOG).at(-1)?.body)).toMatch(/Nickname.*Roles/);
  });

  it("gives XP once a minute and announces level-ups", async () => {
    const { bot } = setup();
    await ready(bot);
    await bot.saveSection("leveling", { enabled: true, rewards: [{ level: 1, role: ROLE.staff }] });
    const say = (id: string) =>
      bot.onDispatch("MESSAGE_CREATE", {
        id,
        channel_id: GENERAL,
        guild_id: G,
        author: user(USER.target, "target"),
        member: { roles: [ROLE.member] },
        content: "hi",
        timestamp: new Date().toISOString(),
      });
    await say("800000000000000001");
    const first = bot.store.level(USER.target)!.xp;
    await say("800000000000000002");
    expect(bot.store.level(USER.target)!.xp).toBe(first); // cooldown
    bot.store.setXp(USER.target, "target", 95, 0);
    await say("800000000000000003");
    expect(JSON.stringify(posts(GENERAL).at(-1)?.body)).toContain("level 1");
    expect(
      calls.some(
        (c) =>
          c.method === "PUT" &&
          c.path === `/guilds/${G}/members/${USER.target}/roles/${ROLE.staff}`,
      ),
    ).toBe(true);
    const rank = await bot.interaction(command("rank") as never);
    expect(JSON.stringify(rank)).toBeTruthy();
    const board = await bot.interaction(command("leaderboard") as never);
    expect(JSON.stringify(board)).toContain(`<@${USER.target}>`);
  });

  it("opens a ticket from the button and closes it with a transcript", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("tickets", {
      enabled: true,
      category: CATEGORY,
      staffRoles: [ROLE.staff],
      transcriptChannel: LOG,
    });
    const click = {
      ...command(""),
      type: 3,
      member: { user: user(USER.target, "target"), roles: [ROLE.member], permissions: "0" },
      data: { custom_id: "ticket:open" },
    };
    const modal = await bot.interaction(click as never);
    expect(modal.type).toBe(9);
    const submit = {
      ...click,
      type: 5,
      data: {
        custom_id: "ticket:form",
        components: [
          { components: [{ custom_id: "subject", value: "Can't log in" }] },
          { components: [{ custom_id: "details", value: "" }] },
        ],
      },
    };
    expect((await bot.interaction(submit as never)).type).toBe(5);
    await settle();
    const created = calls.find((c) => c.method === "POST" && c.path === `/guilds/${G}/channels`);
    expect(created?.body).toMatchObject({ name: "ticket-0001-target", parent_id: CATEGORY });
    expect(JSON.stringify(edits().at(-1)?.body)).toContain("<#600000000000000001>");
    // A second ticket is refused while the first is open.
    bot.guild!.channels.set("600000000000000001", { id: "600000000000000001", type: 0 });
    expect(JSON.stringify(await bot.interaction(click as never))).toContain(
      "already have an open ticket",
    );

    const close = command("ticket", [{ name: "close", type: 1, options: [] }], {
      invoker: USER.target,
      roles: [ROLE.member],
      perms: "0",
      channel: "600000000000000001",
    });
    expect(JSON.stringify(await bot.interaction(close as never))).toContain("Closing ticket");
    await settle();
    const transcript = posts(LOG).at(-1);
    expect(JSON.stringify(transcript?.body)).toContain("Ticket #1 closed");
    expect(
      calls.some((c) => c.method === "DELETE" && c.path === "/channels/600000000000000001"),
    ).toBe(true);
    expect(bot.store.ticket("600000000000000001")).toBeNull();
  });

  it("runs giveaways and reminders on the timer", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.interaction(
      command("giveaway", [
        {
          name: "start",
          type: 1,
          options: [
            { name: "prize", type: 3, value: "Nitro" },
            { name: "duration", type: 3, value: "1h" },
          ],
        },
      ]) as never,
    );
    await settle();
    const postId = "500000000000000001";
    expect(bot.store.giveaway(postId)?.prize).toBe("Nitro");
    const enter = {
      ...command(""),
      type: 3,
      member: { user: user(USER.target, "target"), roles: [], permissions: "0" },
      message: { id: postId, channel_id: GENERAL },
      data: { custom_id: "giveaway:enter" },
    };
    expect(JSON.stringify(await bot.interaction(enter as never))).toContain("You're in");
    expect(JSON.stringify(await bot.interaction(enter as never))).toContain("already entered");

    await bot.interaction(
      command("remind", [
        { name: "in", type: 3, value: "10m" },
        { name: "about", type: 3, value: "stretch" },
      ]) as never,
    );
    await bot.tick(Date.now() + 2 * 3_600_000);
    expect(
      calls.some(
        (c) => c.method === "PATCH" && c.path === `/channels/${GENERAL}/messages/${postId}`,
      ),
    ).toBe(true);
    const texts = posts(GENERAL).map((p) => JSON.stringify(p.body));
    expect(texts.some((t) => t.includes(`<@${USER.target}>`) && t.includes("Nitro"))).toBe(true);
    expect(texts.some((t) => t.includes("stretch"))).toBe(true);
    expect(bot.store.giveaway(postId)?.winnerIds).toEqual([USER.target]);
  });

  it("answers utility commands", async () => {
    const { bot } = setup();
    await ready(bot);
    const poll = await bot.interaction(
      command("poll", [
        { name: "question", type: 3, value: "Lunch?" },
        { name: "answers", type: 3, value: "Pizza | Tacos" },
      ]) as never,
    );
    expect(poll).toMatchObject({
      type: 4,
      data: { poll: { question: { text: "Lunch?" }, duration: 24 } },
    });
    expect(JSON.stringify(await bot.interaction(command("serverinfo") as never))).toContain(
      "Refract",
    );
    const modal = await bot.interaction(
      command("announce", [{ name: "channel", type: 7, value: GENERAL }]) as never,
    );
    expect(modal).toMatchObject({ type: 9, data: { custom_id: `announce:${GENERAL}:0` } });
  });

  it("syncs AutoMod rules when its settings are saved", async () => {
    const { bot } = setup();
    await ready(bot);
    const warning = await bot.saveSection("automod", { enabled: true, blockedWords: ["nope"] });
    expect(warning).toBeNull();
    const created = calls.filter(
      (c) => c.method === "POST" && c.path === `/guilds/${G}/auto-moderation/rules`,
    );
    expect(created.map((c) => (c.body as { name: string }).name)).toContain(
      "Refract · Blocked words",
    );
  });
});

describe("the AI check", () => {
  const ALERTS = "200000000000000009";
  const GUARD = "@cf/meta/llama-guard-3-8b";
  async function aiBot(automod: Record<string, unknown> = {}) {
    const ai = fakeAi();
    const { bot } = setup({ AI: ai });
    await ready(bot);
    await bot.saveSection("moderation", { logChannel: LOG, dmMembers: false });
    await bot.saveSection("automod", { enabled: true, ai: true, alertChannel: ALERTS, ...automod });
    calls = [];
    return { bot, ai };
  }
  let n = 0;
  const message = (extra: Record<string, unknown>) => ({
    id: `71000000000000${String(++n).padStart(4, "0")}`,
    channel_id: GENERAL,
    guild_id: G,
    author: user(USER.target, "target"),
    member: { roles: [ROLE.member] },
    content: "",
    timestamp: new Date().toISOString(),
    ...extra,
  });
  const deleted = (id: string) =>
    calls.some((c) => c.method === "DELETE" && c.path === `/channels/${GENERAL}/messages/${id}`);
  const attachment = (name: string, type = "image/png") => ({
    url: `https://cdn.discordapp.com/attachments/1/2/${name}`,
    proxy_url: `https://media.discordapp.net/attachments/1/2/${name}?ex=1&hm=2`,
    filename: name,
    content_type: type,
    width: 1000,
    height: 1000,
  });

  it("removes an unsafe image, records a case and alerts staff", async () => {
    const { bot } = await aiBot();
    const m = message({ attachments: [attachment("nsfw.png")] });
    await bot.onDispatch("MESSAGE_CREATE", m);
    expect(deleted(m.id)).toBe(true);
    expect(JSON.stringify(posts(LOG).at(-1)?.body)).toContain(
      "image nsfw.png: nudity or sexual content",
    );
    expect(JSON.stringify(posts(ALERTS).at(-1)?.body)).toContain("removed a message");
  });

  it("checks a still of a video, falling back to WebP when JPEG isn't offered", async () => {
    const { bot } = await aiBot();
    const m = message({ attachments: [attachment("nsfw-noconvert.mp4", "video/mp4")] });
    await bot.onDispatch("MESSAGE_CREATE", m);
    expect(pictureFetches.some((u) => u.includes("format=jpeg"))).toBe(true);
    expect(pictureFetches.some((u) => u.includes("format=webp"))).toBe(true);
    expect(deleted(m.id)).toBe(true);
  });

  it("leaves a picture it isn't sure about and tells staff", async () => {
    const { bot } = await aiBot();
    const m = message({ attachments: [attachment("maybe.png")] });
    await bot.onDispatch("MESSAGE_CREATE", m);
    expect(deleted(m.id)).toBe(false);
    expect(JSON.stringify(posts(ALERTS).at(-1)?.body)).toContain("was left up");
  });

  it("checks GIFs and link previews that arrive as an edit, once", async () => {
    const { bot, ai } = await aiBot();
    const m = message({ content: "look https://tenor.com/view/x" });
    await bot.onDispatch("MESSAGE_CREATE", m);
    const update = {
      id: m.id,
      channel_id: GENERAL,
      guild_id: G,
      embeds: [
        { type: "gifv", thumbnail: { proxy_url: "https://images-ext-1.discordapp.net/nsfw.png" } },
      ],
    };
    await bot.onDispatch("MESSAGE_UPDATE", update);
    expect(deleted(m.id)).toBe(true);
    const visionRuns = ai.runs.filter((r) => r !== GUARD).length;
    await bot.onDispatch("MESSAGE_UPDATE", update);
    expect(ai.runs.filter((r) => r !== GUARD).length).toBe(visionRuns);
  });

  it("skips pictures when that part is off, and skips staff entirely", async () => {
    const { bot, ai } = await aiBot({ aiMedia: false });
    const m = message({ attachments: [attachment("nsfw.png")] });
    await bot.onDispatch("MESSAGE_CREATE", m);
    expect(deleted(m.id)).toBe(false);
    await bot.saveSection("automod", { enabled: true, ai: true });
    const staff = message({
      author: user(USER.mod, "mod"),
      member: { roles: [ROLE.mod] },
      content: "hateword",
      attachments: [attachment("nsfw.png")],
    });
    await bot.onDispatch("MESSAGE_CREATE", staff);
    expect(deleted(staff.id)).toBe(false);
    expect(ai.runs).toHaveLength(0);
  });

  it("covers a bad name with a nickname when someone joins, and checks it only once", async () => {
    const { bot, ai } = await aiBot();
    const member = {
      guild_id: G,
      user: { ...user("400000000000000077", "hateword_fan"), banner: null },
      roles: [],
      nick: null,
    };
    await bot.onDispatch("GUILD_MEMBER_ADD", member);
    const rename = calls.find(
      (c) => c.method === "PATCH" && c.path === `/guilds/${G}/members/400000000000000077`,
    );
    expect(rename?.body).toEqual({ nick: "Renamed member" });
    expect(JSON.stringify(posts(LOG).at(-1)?.body)).toContain("username");
    expect(JSON.stringify(posts(ALERTS).at(-1)?.body)).toContain("flagged a profile");
    const before = ai.runs.length;
    await bot.onDispatch("GUILD_MEMBER_UPDATE", { ...member, nick: "Renamed member" });
    // Only the new nickname is checked.
    expect(ai.runs.length).toBe(before + 1);
  });

  it("just removes a bad nickname", async () => {
    const { bot } = await aiBot();
    await bot.onDispatch("GUILD_MEMBER_UPDATE", {
      guild_id: G,
      user: user(USER.target, "target"),
      roles: [ROLE.member],
      nick: "hateword",
    });
    const rename = calls.find(
      (c) => c.method === "PATCH" && c.path === `/guilds/${G}/members/${USER.target}`,
    );
    expect(rename?.body).toEqual({ nick: null });
  });

  it("kicks for an unsafe avatar when set to, after recording the case", async () => {
    const { bot } = await aiBot({ profileAction: "kick" });
    await bot.onDispatch("GUILD_MEMBER_ADD", {
      guild_id: G,
      user: { ...user("400000000000000078", "fine"), avatar: "nsfw", banner: null },
      roles: [],
    });
    const caseAt = calls.findIndex(
      (c) => c.method === "POST" && c.path === `/channels/${LOG}/messages`,
    );
    const kickAt = calls.findIndex(
      (c) => c.method === "DELETE" && c.path === `/guilds/${G}/members/400000000000000078`,
    );
    expect(caseAt).toBeGreaterThan(-1);
    expect(kickAt).toBeGreaterThan(caseAt);
    expect(pictureFetches.some((u) => u.includes("/avatars/400000000000000078/nsfw.png"))).toBe(
      true,
    );
  });

  it("fetches the banner on joining and times out when set to", async () => {
    const { bot } = await aiBot({ profileAction: "timeout", timeoutMinutes: 30 });
    await bot.onDispatch("GUILD_MEMBER_ADD", {
      guild_id: G,
      user: user("400000000000000079", "fine"),
      roles: [],
    });
    expect(calls.some((c) => c.method === "GET" && c.path === "/users/400000000000000079")).toBe(
      true,
    );
    // Nothing was flagged (the fake user has no banner): no action.
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });
});
