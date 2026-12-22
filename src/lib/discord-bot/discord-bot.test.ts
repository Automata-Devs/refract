import { describe, expect, it } from "vitest";
import { desiredRules, INVITE_PATTERN, planRules, PREFIX } from "./automod";
import { commandGroups, SERVER_COMMANDS } from "./commands";
import { botConfig, readConfig } from "./config";
import { caseEmbed, pickWinners, pollAnswers, ticketName, transcript } from "./format";
import { bar, levelFor, levelMessage, rewardRoles, totalXpFor, xpToNext } from "./levels";
import { hasPerm, outranks, perms, PERM } from "./permissions";
import { formatDuration, parseDuration, snowflakeTime } from "./time";

describe("durations", () => {
  it("reads what people type", () => {
    expect(parseDuration("10m")).toBe(600_000);
    expect(parseDuration("2h30m")).toBe(9_000_000);
    expect(parseDuration("1d")).toBe(86_400_000);
    expect(parseDuration("1 week")).toBe(604_800_000);
    expect(parseDuration("45s")).toBe(45_000);
    expect(parseDuration("15")).toBe(900_000);
    expect(parseDuration("soon")).toBeNull();
    expect(parseDuration("10x")).toBeNull();
    expect(parseDuration("")).toBeNull();
  });

  it("writes durations with at most two units", () => {
    expect(formatDuration(9_000_000)).toBe("2 hours 30 minutes");
    expect(formatDuration(86_400_000 + 3_600_000 + 60_000)).toBe("1 day 1 hour");
    expect(formatDuration(1000)).toBe("1 second");
  });

  it("knows when a Discord id was made", () => {
    expect(new Date(snowflakeTime("175928847299117063")).toISOString()).toBe(
      "2016-04-30T11:18:25.796Z",
    );
  });
});

describe("levels", () => {
  it("turns XP into levels and back", () => {
    expect(xpToNext(0)).toBe(100);
    expect(levelFor(0)).toEqual({ level: 0, into: 0, needed: 100 });
    expect(levelFor(99).level).toBe(0);
    expect(levelFor(100)).toEqual({ level: 1, into: 0, needed: 155 });
    for (const l of [1, 5, 20, 60]) expect(levelFor(totalXpFor(l)).level).toBe(l);
  });

  it("picks reward roles, stacked or only the highest", () => {
    const rewards = [
      { level: 5, role: "a" },
      { level: 10, role: "b" },
      { level: 20, role: "c" },
    ];
    expect(rewardRoles(12, rewards, true)).toEqual({ keep: ["a", "b"], drop: ["c"] });
    expect(rewardRoles(12, rewards, false)).toEqual({ keep: ["b"], drop: ["a", "c"] });
    expect(rewardRoles(1, rewards, true)).toEqual({ keep: [], drop: ["a", "b", "c"] });
  });

  it("fills in the level-up message and draws progress", () => {
    expect(levelMessage("{user} hit {level}, {name}!", "42", "Owen", 3)).toBe("<@42> hit 3, Owen!");
    expect(bar(50, 100, 10)).toBe("▰▰▰▰▰▱▱▱▱▱");
  });
});

describe("permissions", () => {
  it("reads permission bits, with Administrator meaning everything", () => {
    expect(hasPerm(perms("BAN_MEMBERS"), "BAN_MEMBERS")).toBe(true);
    expect(hasPerm(perms("KICK_MEMBERS"), "BAN_MEMBERS")).toBe(false);
    expect(hasPerm(PERM.ADMINISTRATOR.toString(), "MODERATE_MEMBERS")).toBe(true);
    expect(hasPerm(null, "VIEW_CHANNEL")).toBe(false);
  });

  it("only lets people act on members below them", () => {
    const pos = new Map([
      ["mod", 5],
      ["helper", 3],
      ["admin", 9],
    ]);
    const mod = { id: "1", roles: ["mod"] };
    expect(outranks(mod, { id: "2", roles: ["helper"] }, "owner", pos)).toBe(true);
    expect(outranks(mod, { id: "3", roles: ["admin"] }, "owner", pos)).toBe(false);
    expect(outranks(mod, { id: "4", roles: ["mod"] }, "owner", pos)).toBe(false);
    expect(outranks(mod, { id: "owner", roles: [] }, "owner", pos)).toBe(false);
    expect(outranks(mod, mod, "owner", pos)).toBe(false);
    expect(outranks({ id: "owner", roles: [] }, { id: "3", roles: ["admin"] }, "owner", pos)).toBe(
      true,
    );
  });
});

describe("AutoMod rules", () => {
  const config = readConfig({
    guildId: "100000000000000001",
    logs: { channel: "200000000000000002" },
    automod: { enabled: true, blockedWords: ["bad*", "bad*", "worse"], timeoutMinutes: 10 },
  });

  it("builds Discord's rules from the settings", () => {
    const rules = desiredRules(config);
    expect(rules.map((r) => r.name)).toEqual([
      `${PREFIX}Blocked words`,
      `${PREFIX}Links`,
      `${PREFIX}Language filters`,
      `${PREFIX}Spam`,
      `${PREFIX}Mass mentions`,
    ]);
    const words = rules[0];
    expect(words.trigger_metadata).toEqual({ keyword_filter: ["bad*", "worse"] });
    expect(words.actions.map((a) => a.type)).toEqual([1, 2, 3]);
    expect(words.actions[1].metadata).toEqual({ channel_id: "200000000000000002" });
    expect(rules[1].trigger_metadata).toMatchObject({ regex_patterns: [INVITE_PATTERN] });
    // Spam rules can't time people out.
    expect(rules[3].actions.map((a) => a.type)).toEqual([1, 2]);
  });

  it("asks for no rules when AutoMod is off", () => {
    expect(desiredRules(readConfig({ automod: { enabled: false } }))).toEqual([]);
  });

  it("only touches its own rules", () => {
    const wanted = desiredRules(config).slice(0, 2);
    const plan = planRules(
      [
        { id: "1", name: `${PREFIX}Blocked words`, trigger_type: 1 },
        { id: "2", name: `${PREFIX}Spam`, trigger_type: 3 },
        { id: "3", name: "Made by hand", trigger_type: 1 },
      ],
      wanted,
    );
    expect(plan.update.map((u) => u.id)).toEqual(["1"]);
    expect(plan.create.map((r) => r.name)).toEqual([`${PREFIX}Links`]);
    expect(plan.remove).toEqual(["2"]);
  });

  it("matches invite links in their usual forms", () => {
    // Discord uses Rust regex; (?i) becomes the i flag here.
    const re = new RegExp(INVITE_PATTERN.replace("(?i)", ""), "i");
    for (const s of [
      "discord.gg/abc",
      "https://discord.com/invite/Refract",
      "DISCORDAPP.COM/invite/x",
    ])
      expect(re.test(s)).toBe(true);
    expect(re.test("discord.com/channels/1/2")).toBe(false);
  });
});

describe("settings", () => {
  it("fills in defaults and drops bad values instead of failing", () => {
    const c = readConfig({
      moderation: { logChannel: "not-an-id", warnLimit: 99 },
      tickets: { staffRoles: ["123456789012345678", "x"] },
    });
    expect(c.moderation.logChannel).toBeNull();
    expect(c.moderation.warnSteps).toEqual([]);
    expect(c.tickets.staffRoles).toEqual([]);
    expect(c.leveling.enabled).toBe(false);
    expect(readConfig(undefined).automod.spam).toBe(true);
    expect(botConfig.parse({}).guildId).toBeNull();
  });
});

describe("settings from before there were several warning steps", () => {
  it("keeps the automatic timeout", () => {
    const c = readConfig({ moderation: { warnLimit: 3, warnTimeoutMinutes: 120 } });
    expect(c.moderation.warnSteps).toEqual([{ warnings: 3, action: "timeout", minutes: 120 }]);
    // Removing the step later must not bring it back.
    const cleared = { ...c, moderation: { ...c.moderation, warnSteps: [] } };
    expect(readConfig(cleared).moderation.warnSteps).toEqual([]);
  });
});

describe("messages", () => {
  it("formats cases for the mod log", () => {
    const e = caseEmbed({
      id: 7,
      kind: "timeout",
      userId: "1",
      userTag: "someone",
      modId: "2",
      modTag: "mod",
      reason: null,
      durationMs: 3_600_000,
      created: 0,
    });
    expect(e.title).toBe("Case #7 · Timeout");
    expect(e.fields?.map((f) => f.value)).toContain("1 hour");
    expect(e.fields?.at(-1)?.value).toBe("No reason given");
  });

  it("checks poll answers against Discord's limits", () => {
    expect(pollAnswers("Pizza | Tacos | Pizza ")).toEqual(["Pizza", "Tacos"]);
    expect(pollAnswers("only one")).toBeNull();
    expect(pollAnswers(Array.from({ length: 11 }, (_, i) => `a${i}`).join("|"))).toBeNull();
    expect(pollAnswers(`ok | ${"x".repeat(56)}`)).toBeNull();
  });

  it("names ticket channels the way Discord allows", () => {
    expect(ticketName(12, "Owen.J_99!")).toBe("ticket-0012-owen-j-99");
    expect(ticketName(3, "✨")).toBe("ticket-0003");
  });

  it("picks different winners", () => {
    let n = 0;
    const winners = pickWinners(["a", "b", "c", "d"], 3, () => [0.9, 0.1, 0.5][n++ % 3]);
    expect(new Set(winners).size).toBe(3);
    expect(pickWinners(["a"], 5)).toEqual(["a"]);
  });

  it("writes transcripts oldest first with attachments", () => {
    const text = transcript(
      [
        {
          authorTag: "a",
          authorId: "1",
          content: "hi",
          attachments: ["https://x/y.png"],
          created: 0,
        },
      ],
      "Ticket #1",
    );
    expect(text).toContain("[1970-01-01 00:00 UTC] a (1): hi");
    expect(text).toContain("attachment: https://x/y.png");
  });
});

describe("commands", () => {
  it("stays within Discord's limits", () => {
    expect(SERVER_COMMANDS.length).toBeLessThanOrEqual(100);
    const names = SERVER_COMMANDS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of SERVER_COMMANDS) {
      if (!("description" in c)) {
        // Right-click commands: any short name, no description or options.
        expect(c.name.length).toBeLessThanOrEqual(32);
        continue;
      }
      expect(c.name).toMatch(/^[a-z0-9_-]{1,32}$/);
      expect(c.description.length).toBeLessThanOrEqual(100);
      const opts = ("options" in c ? c.options : []) as {
        name: string;
        description: string;
        required?: boolean;
        options?: { description: string; required?: boolean }[];
      }[];
      // Required options must come before optional ones.
      const check = (list: { required?: boolean; description: string }[]) => {
        let optional = false;
        for (const o of list) {
          expect(o.description.length).toBeLessThanOrEqual(100);
          if (o.required) expect(optional).toBe(false);
          else optional = true;
        }
      };
      if (opts[0] && "options" in opts[0] && opts[0].options)
        opts.forEach((s) => check(s.options ?? []));
      else check(opts);
    }
  });
});

describe("the bot's own emoji", async () => {
  const { ICONS, icon, buttonIcon, setIconIds } = await import("./emoji");
  const { EMOJI_IMAGES } = await import("../../../worker/bot/emoji-images");

  it("has a drawing for every emoji, small enough for Discord", () => {
    expect(Object.keys(EMOJI_IMAGES).sort()).toEqual(Object.keys(ICONS).sort());
    for (const [name, png] of Object.entries(EMOJI_IMAGES)) {
      expect(name).toMatch(/^(?!rf)[a-z]{2,30}$/);
      const bytes = Buffer.from(png, "base64");
      expect(bytes.subarray(1, 4).toString()).toBe("PNG");
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([128, 128]);
      expect(bytes.length).toBeLessThan(256 * 1024);
    }
  });

  it("uses the uploaded emoji once there are ids, and never an ordinary one", () => {
    setIconIds({});
    expect(icon("check")).toBe("");
    expect(buttonIcon("ticket")).toEqual({});
    setIconIds({ check: "111", ticket: "222" });
    expect(icon("check")).toBe("<:check:111>");
    expect(buttonIcon("ticket")).toEqual({ emoji: { id: "222", name: "ticket" } });
    expect(icon("lock")).toBe("");
    setIconIds({});
  });
});

describe("the command list", () => {
  it("covers every typed command, and hides staff ones from members", () => {
    const typed = SERVER_COMMANDS.filter((c) => "description" in c).map((c) => c.name);
    const names = (permissions?: string | null) =>
      commandGroups(permissions).flatMap((g) => g.commands.map((c) => c.name));
    expect(names().sort()).toEqual([...typed].sort());
    expect(names("0")).toContain("rank");
    expect(names("0")).not.toContain("ban");
    expect(names(null)).not.toContain("ban");
    expect(names(perms("ADMINISTRATOR"))).toContain("ban");
    expect(names(perms("KICK_MEMBERS"))).toContain("kick");
  });
});
