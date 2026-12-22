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
/** Requests with this method get a 403, to see what the bot does when Discord refuses. */
let refuse: string | null = null;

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
  refuse = null;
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
      if (method === refuse) return new Response("{}", { status: 403 });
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
      if (method === "GET" && path === `/guilds/${G}/members/${USER.target}`)
        return json({ user: user(USER.target, "target"), roles: [ROLE.member] });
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

describe("moderation tools", () => {
  const onTarget = (name: string, more: unknown[] = []) =>
    command(name, [{ name: "user", type: 6, value: USER.target }, ...more], {
      resolved: targetResolved,
    }) as never;
  const lifted = () =>
    calls.filter((c) => c.method === "DELETE" && c.path === `/guilds/${G}/bans/${USER.target}`);

  it("lifts a temporary ban when its time is up, once", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.interaction(onTarget("ban", [{ name: "duration", type: 3, value: "2d" }]));
    await settle();
    await bot.tick(Date.now() + 86_400_000);
    expect(lifted()).toHaveLength(0);
    await bot.tick(Date.now() + 2 * 86_400_000 + 1000);
    expect(lifted()).toHaveLength(1);
    await bot.tick(Date.now() + 3 * 86_400_000);
    expect(lifted()).toHaveLength(1);
    expect(bot.store.casesFor(USER.target).map((c) => c.kind)).toEqual(["unban", "ban"]);
  });

  it("keeps a permanent ban that replaced a temporary one", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.interaction(onTarget("ban", [{ name: "duration", type: 3, value: "2d" }]));
    await settle();
    await bot.interaction(onTarget("ban"));
    await settle();
    await bot.tick(Date.now() + 30 * 86_400_000);
    expect(lifted()).toHaveLength(0);
  });

  it("follows the warning steps, leaving out expired warnings", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("moderation", {
      logChannel: LOG,
      warnExpiryDays: 30,
      warnSteps: [
        { warnings: 3, action: "ban", minutes: 1440 },
        { warnings: 2, action: "timeout", minutes: 60 },
      ],
    });
    bot.store.addCase({
      kind: "warn",
      userId: USER.target,
      userTag: "target",
      modId: USER.mod,
      modTag: "mod",
      reason: "long ago",
      durationMs: null,
      created: Date.now() - 40 * 86_400_000,
    });
    const warn = async () => {
      await bot.interaction(onTarget("warn", [{ name: "reason", type: 3, value: "x" }]));
      await settle();
    };
    const kinds = () => bot.store.casesFor(USER.target).map((c) => c.kind);
    await warn();
    expect(kinds()).toEqual(["warn", "warn"]);
    await warn();
    expect(kinds()[0]).toBe("timeout");
    await warn();
    expect(kinds()[0]).toBe("ban");
    await bot.tick(Date.now() + 86_400_000 + 1000);
    expect(lifted()).toHaveLength(1);
  });

  it("corrects a case's reason in the mod log too", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("moderation", { logChannel: LOG });
    await bot.interaction(onTarget("warn", [{ name: "reason", type: 3, value: "typo" }]));
    await settle();
    const { id } = bot.store.casesFor(USER.target)[0];
    const edit = [
      {
        name: "reason",
        type: 1,
        options: [
          { name: "case", type: 4, value: id },
          { name: "reason", type: 3, value: "Spamming links" },
        ],
      },
    ];
    await bot.interaction(command("case", edit) as never);
    await settle();
    expect(bot.store.case(id)?.reason).toBe("Spamming links");
    const patch = calls.find(
      (c) => c.method === "PATCH" && c.path.startsWith(`/channels/${LOG}/messages/5`),
    );
    expect(JSON.stringify(patch?.body)).toContain("Spamming links");
  });

  it("unlocking gives back only what locking took", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    const SEND = 2048;
    const denies = () =>
      calls
        .filter((c) => c.method === "PUT" && c.path === `/channels/${GENERAL}/permissions/${G}`)
        .map((c) => Number((c.body as { deny: string }).deny) & SEND);
    const run = async (name: string, deny: string) => {
      bot.guild!.channels.get(GENERAL)!.permission_overwrites = [
        { id: G, type: 0, allow: "0", deny },
      ];
      await bot.interaction(command(name) as never);
      await settle();
    };
    await run("lock", String(SEND));
    await run("unlock", String(SEND));
    expect(denies()).toEqual([SEND, SEND]); // Nobody could talk there before either.
    await run("lock", "0");
    await run("unlock", String(SEND));
    expect(denies().slice(2)).toEqual([SEND, 0]);
    // A failed unlock keeps what to go back to.
    await run("lock", String(SEND));
    refuse = "PUT";
    await run("unlock", String(SEND));
    refuse = null;
    await run("unlock", String(SEND));
    expect(denies().at(-1)).toBe(SEND);
  });

  it("suggests banned members and giveaways while typing", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.interaction(onTarget("ban"));
    await settle();
    bot.store.addGiveaway({
      messageId: "500000000000000099",
      channelId: GENERAL,
      prize: "Prism",
      winners: 1,
      ends: Date.now() + 1000,
      hostId: USER.mod,
    });
    const typing = (name: string, options: unknown[]) =>
      bot.interaction({ ...command(name, options), type: 4 } as never);
    expect(
      await typing("unban", [{ name: "user_id", type: 3, value: "TAR", focused: true }]),
    ).toEqual({
      type: 8,
      data: { choices: [{ name: `target (${USER.target})`, value: USER.target }] },
    });
    const giveaway = (sub: string) =>
      typing("giveaway", [
        {
          name: sub,
          type: 1,
          options: [{ name: "message_id", type: 3, value: "pri", focused: true }],
        },
      ]);
    expect(JSON.stringify(await giveaway("end"))).toContain("500000000000000099");
    expect(await giveaway("reroll")).toEqual({ type: 8, data: { choices: [] } });
  });
});

describe("reports", () => {
  const MSG = "710000000000000001";
  const message = {
    id: MSG,
    channel_id: GENERAL,
    author: user(USER.target, "target"),
    content: "look",
    timestamp: "",
  };
  const reportIt = (invoker: string) => {
    const c = command("Report to staff", [], { invoker, perms: "0", roles: [] });
    return {
      ...c,
      data: { ...c.data, type: 3, target_id: MSG, resolved: { messages: { [MSG]: message } } },
    } as never;
  };
  const submit = (custom_id: string) =>
    ({
      ...command("x", [], { invoker: USER.admin, perms: "0" }),
      type: 5,
      data: { custom_id, components: [{ components: [{ custom_id: "why", value: "rude" }] }] },
    }) as never;
  const press = (action: string, perms: string, roles = [ROLE.mod]) =>
    ({
      ...command("x", [], { perms, roles }),
      type: 3,
      message: { id: "500000000000000001", channel_id: LOG, embeds: [{ title: "t" }] },
      data: { custom_id: `report:${action}:${GENERAL}:${MSG}:${USER.target}` },
    }) as never;
  const MOD = "1099511635968"; // Manage Messages + Timeout Members

  async function reported() {
    const s = setup();
    await ready(s.bot);
    await s.bot.saveSection("moderation", { reportChannel: LOG });
    const form = (await s.bot.interaction(reportIt(USER.admin))) as {
      type: number;
      data: { custom_id: string };
    };
    expect(form.type).toBe(9);
    await s.bot.interaction(submit(form.data.custom_id));
    await s.settle();
    return s;
  }

  it("needs a channel, and reaches staff once per message", async () => {
    const off = setup();
    await ready(off.bot);
    expect(JSON.stringify(await off.bot.interaction(reportIt(USER.admin)))).toContain("set up");
    const { bot } = await reported();
    expect(posts(LOG)).toHaveLength(1);
    expect(JSON.stringify(posts(LOG)[0].body)).toMatch(/look.*rude/);
    expect(JSON.stringify(await bot.interaction(reportIt(USER.mod)))).toContain("already reported");
  });

  it("lets staff settle it once, and nobody else", async () => {
    const { bot, settle } = await reported();
    const denied = await bot.interaction(press("warn", "0", []));
    expect(JSON.stringify(denied)).toContain("permission");
    await bot.interaction(press("warn", MOD));
    await settle();
    expect(
      calls.some((c) => c.method === "DELETE" && c.path === `/channels/${GENERAL}/messages/${MSG}`),
    ).toBe(true);
    expect(bot.store.casesFor(USER.target).map((c) => c.kind)).toEqual(["warn"]);
    const closed = calls.find(
      (c) => c.method === "PATCH" && c.path === `/channels/${LOG}/messages/500000000000000001`,
    );
    expect(closed?.body).toMatchObject({ components: [] });
    await bot.interaction(press("timeout", MOD));
    await settle();
    expect(bot.store.casesFor(USER.target)).toHaveLength(1);
  });

  it("does nothing when the member outranks the moderator", async () => {
    const { bot, settle } = await reported();
    await bot.interaction(press("timeout", MOD, []));
    await settle();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    // Still open for someone who can.
    await bot.interaction(press("timeout", MOD));
    await settle();
    expect(bot.store.casesFor(USER.target).map((c) => c.kind)).toEqual(["timeout"]);
  });
});

describe("newcomers and roles", () => {
  const rolePath = (id: string, role: string) => `/guilds/${G}/members/${id}/roles/${role}`;

  it("welcomes someone, gives the first roles and says goodbye", async () => {
    const { bot } = setup();
    await ready(bot);
    await bot.saveSection("welcome", {
      channel: GENERAL,
      message: "Hi {name}, welcome to {server} (#{count})",
      dm: "Read the rules",
      goodbye: "{user} left",
      autoRoles: [ROLE.member, ROLE.mod],
    });
    const nova = user("410000000000000001", "nova");
    await bot.onDispatch("GUILD_MEMBER_ADD", { guild_id: G, user: nova, roles: [] });
    expect(calls.some((c) => c.method === "PUT" && c.path === rolePath(nova.id, ROLE.member))).toBe(
      true,
    );
    expect(calls.some((c) => c.path === rolePath(nova.id, ROLE.mod))).toBe(false);
    expect(JSON.stringify(posts(GENERAL)[0].body)).toContain("Hi nova, welcome to Refract (#11)");
    expect(posts("dm1")).toHaveLength(1);
    await bot.onDispatch("GUILD_MEMBER_REMOVE", { guild_id: G, user: nova });
    expect(posts(GENERAL).at(-1)?.body).toMatchObject({ content: "nova left" });
  });

  it("lets members pick roles, but never a staff role", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("roles", { roles: [ROLE.member, ROLE.staff, ROLE.mod] });
    const click = (custom_id: string, values?: string[]) =>
      ({
        ...command("x", [], { invoker: USER.target, roles: [ROLE.member] }),
        type: 3,
        data: { custom_id, values },
      }) as never;
    const menu = JSON.stringify(await bot.interaction(click("roles:open")));
    expect(menu).toContain(ROLE.staff); // Named "Staff", but it can't do anything special.
    expect(menu).not.toContain(ROLE.mod);
    await bot.interaction(click("roles:set", [ROLE.staff, ROLE.mod]));
    await settle();
    const changes = calls.filter((c) => c.path.includes("/roles/")).map((c) => [c.method, c.path]);
    expect(changes).toEqual([
      ["DELETE", rolePath(USER.target, ROLE.member)],
      ["PUT", rolePath(USER.target, ROLE.staff)],
    ]);
  });
});

describe("everyday commands", () => {
  const click = (custom_id: string, values?: string[], more: object = {}) =>
    ({ ...command("x"), type: 3, data: { custom_id, values }, ...more }) as never;

  it("shows only what a member can use in /help, within Discord's limits", async () => {
    const { bot } = setup();
    await ready(bot);
    for (const c of ["ban", "untimeout"]) bot.commandIds[c] = "123456789012345678901";
    const fields = async (perms: string) => {
      const res = (await bot.interaction(command("help", [], { perms }) as never)) as {
        data: { embeds: { fields: { name: string; value: string }[] }[] };
      };
      return res.data.embeds[0].fields;
    };
    expect(JSON.stringify(await fields("0"))).not.toContain("ban");
    const all = await fields("8");
    expect(JSON.stringify(all)).toContain("</ban:123456789012345678901>");
    // With every command linked, no group may be cut off.
    const linked = all.map((f) => f.value.length + 25 * f.value.split("\n").length);
    expect(Math.max(...linked)).toBeLessThan(1024);
  });

  it("lists and cancels only your own reminders", async () => {
    const { bot } = setup();
    await ready(bot);
    const due = Date.now() + 3_600_000;
    bot.store.addReminder(USER.mod, GENERAL, "stretch", due, Date.now());
    bot.store.addReminder(USER.target, GENERAL, "secret", due, Date.now());
    const list = JSON.stringify(await bot.interaction(command("reminders") as never));
    expect(list).toContain("stretch");
    expect(list).not.toContain("secret");
    await bot.interaction(click("reminder:cancel", ["2"])); // Someone else's.
    await bot.interaction(click("reminder:cancel", ["1"]));
    expect(bot.store.reminderCount(USER.mod)).toBe(0);
    expect(bot.store.reminderCount(USER.target)).toBe(1);
  });

  it("pages through the leaderboard", async () => {
    const { bot } = setup();
    await ready(bot);
    await bot.saveSection("leveling", { enabled: true });
    for (let n = 0; n < 12; n++) bot.store.setXp(`42000000000000${1000 + n}`, `m${n}`, 1000 - n, 0);
    const first = JSON.stringify(await bot.interaction(command("leaderboard") as never));
    expect(first).toContain("Page 1 of 2");
    const next = (await bot.interaction(click("levels:1"))) as { type: number };
    expect(next.type).toBe(7);
    expect(JSON.stringify(next)).toMatch(/`11\.`.*`12\.`/);
  });

  it("announces a giveaway's winners even when its post can't be updated", async () => {
    const { bot } = setup();
    await ready(bot);
    const g = { messageId: "500000000000000098", channelId: GENERAL, prize: "Prism", winners: 1 };
    bot.store.addGiveaway({ ...g, ends: Date.now() - 1, hostId: USER.mod });
    bot.store.enter(g.messageId, USER.target);
    refuse = "PATCH";
    await bot.tick();
    expect(JSON.stringify(posts(GENERAL).at(-1)?.body)).toContain(`<@${USER.target}>`);
    expect(bot.store.giveaway(g.messageId)?.winnerIds).toEqual([USER.target]);
  });

  it("opens a ticket about a topic, and staff claim it", async () => {
    const { bot, settle } = setup();
    await ready(bot);
    await bot.saveSection("tickets", {
      enabled: true,
      staffRoles: [ROLE.staff],
      topics: ["Billing: refunds"],
    });
    const form = (await bot.interaction(click("ticket:topic", ["Billing: refunds"]))) as {
      data: { custom_id: string };
    };
    const opened = {
      ...command("x"),
      type: 5,
      data: {
        custom_id: form.data.custom_id,
        components: [{ components: [{ custom_id: "subject", value: "Help" }] }],
      },
    } as never;
    await bot.interaction(opened);
    await settle();
    const T = "600000000000000001";
    expect(JSON.stringify(posts(T)[0].body)).toContain("Billing: refunds");
    const claim = (perms: string, roles: string[]) =>
      bot.interaction(
        click("ticket:claim", undefined, {
          channel_id: T,
          message: { id: "1", channel_id: T, embeds: [{ title: "Ticket" }] },
          member: { user: user(USER.mod, "mod"), roles, permissions: perms },
        }),
      );
    expect(JSON.stringify(await claim("0", []))).toContain("Only staff");
    expect(JSON.stringify(await claim("0", [ROLE.staff]))).toContain("Handled by");
    expect(bot.store.ticketClaim(T)).toBe(USER.mod);
    await claim("0", [ROLE.staff]);
    expect(bot.store.ticketClaim(T)).toBeNull();
    expect(bot.store.nextTicketNumber()).toBe(2);
    expect(bot.store.nextTicketNumber()).toBe(3);
  });
});
