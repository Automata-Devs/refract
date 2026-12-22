import { describe, expect, it } from "vitest";
import { icon, iconCount, ICONS } from "../../src/lib/discord-bot/emoji";
import { emojiPending, loadEmoji, syncEmoji } from "./emoji";

type E = { id: string; name: string; user?: { id: string } };

/** A bot with only what syncEmoji uses, and an application that starts with `start` emoji. */
function fakeBot(start: E[], store = new Map<string, unknown>()) {
  const emoji = [...start];
  let calls = 0;
  let next = 5000;
  const bot = {
    appId: "app",
    selfId: "bot",
    ctx: {
      storage: {
        get: async (k: string) => structuredClone(store.get(k)),
        put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
      },
    },
    say: () => undefined,
    report: (_: string, e: unknown) => {
      throw e;
    },
    api: async (method: string, path: string, body?: { name: string; image: string }) => {
      calls++;
      if (method === "GET") return { items: structuredClone(emoji) };
      if (method === "POST") {
        expect(body!.image).toMatch(/^data:image\/png;base64,/);
        const made = { id: String(next++), name: body!.name, user: { id: "bot" } };
        emoji.push(made);
        return made;
      }
      const id = path.split("/").pop();
      const at = emoji.findIndex((e) => e.id === id);
      if (at < 0) throw new Error(`404 Unknown Emoji ${id}`);
      emoji.splice(at, 1);
    },
  };
  return { bot: bot as never, emoji, store, calls: () => calls, reset: () => (calls = 0) };
}

const names = Object.keys(ICONS).sort();
const handAdded = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i + 1),
    name: `old${i}`,
    user: { id: "you" },
  }));

describe("the bot's emoji in Discord", () => {
  it("swaps a big hand-made set in steps that each fit a Worker's request limit", async () => {
    const f = fakeBot([...handAdded(60), { id: "999", name: "lock", user: { id: "you" } }]);
    let runs = 0;
    while (await emojiPending(f.bot)) {
      f.reset();
      await syncEmoji(f.bot);
      expect(f.calls()).toBeLessThanOrEqual(35);
      if (++runs > 10) throw new Error("never finished");
    }
    expect(runs).toBeGreaterThan(1);
    expect(f.emoji.map((e) => e.name).sort()).toEqual(names);
    expect(f.emoji.some((e) => e.id === "999")).toBe(false);
    expect(icon("check")).toMatch(/^<:check:\d+>$/);

    f.reset();
    await syncEmoji(f.bot);
    expect(f.calls()).toBe(1);
  });

  it("copes with a record that only says to check again", async () => {
    const f = fakeBot(handAdded(2), new Map([["emoji", { done: false }]]));
    await syncEmoji(f.bot);
    expect(f.emoji.map((e) => e.name).sort()).toEqual(names);
  });

  it("swaps the set for the renamed one and forgets the old names", async () => {
    const old = names.map((n, i) => ({
      id: String(100 + i),
      name: `rf_${n}`,
      user: { id: "bot" },
    }));
    const f = fakeBot(
      old,
      new Map([
        [
          "emoji",
          {
            ids: Object.fromEntries(old.map((e) => [e.name, e.id])),
            versions: Object.fromEntries(old.map((e) => [e.name, "v"])),
            done: false,
          },
        ],
      ]),
    );
    await loadEmoji(f.bot);
    expect(iconCount()).toBe(0);
    for (let i = 0; i < 10 && (await emojiPending(f.bot)); i++) {
      f.reset();
      await syncEmoji(f.bot);
      expect(f.calls()).toBeLessThanOrEqual(35);
    }
    expect(f.emoji.map((e) => e.name).sort()).toEqual(names);
    expect(iconCount()).toBe(names.length);
    expect(Object.keys((f.store.get("emoji") as { ids: object }).ids).sort()).toEqual(names);
  });

  it("keeps what the bot uploaded before a run was cut short, instead of uploading twice", async () => {
    const uploaded = names.map((name, i) => ({ id: String(100 + i), name, user: { id: "bot" } }));
    const f = fakeBot([...uploaded, ...handAdded(3)]);
    await syncEmoji(f.bot);
    expect(f.calls()).toBe(1 + 3);
    expect(f.emoji.map((e) => e.id).sort()).toEqual(uploaded.map((e) => e.id).sort());
    expect(await emojiPending(f.bot)).toBe(false);
  });
});
