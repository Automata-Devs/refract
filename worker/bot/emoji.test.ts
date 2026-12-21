import { describe, expect, it } from "vitest";
import { icon } from "../../src/lib/discord-bot/emoji";
import { syncEmoji } from "./emoji";

/** A bot with only what syncEmoji uses, and an application that starts with `start` emoji. */
function fakeBot(start: { id: string; name: string }[]) {
  const emoji = [...start];
  const calls: string[] = [];
  const store = new Map<string, unknown>();
  let next = 1000;
  const bot = {
    appId: "app",
    ctx: {
      storage: {
        get: async (k: string) => store.get(k),
        put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
      },
    },
    say: () => undefined,
    report: (_: string, e: unknown) => {
      throw e;
    },
    api: async (method: string, path: string, body?: { name: string; image: string }) => {
      calls.push(`${method} ${path}`);
      if (method === "GET") return { items: [...emoji] };
      if (method === "POST") {
        expect(body!.image).toMatch(/^data:image\/png;base64,/);
        const made = { id: String(next++), name: body!.name };
        emoji.push(made);
        return made;
      }
      const id = path.split("/").pop();
      if (!emoji.some((e) => e.id === id)) throw new Error(`404 Unknown Emoji ${id}`);
      emoji.splice(
        emoji.findIndex((e) => e.id === id),
        1,
      );
    },
  };
  return { bot: bot as never, emoji, calls };
}

describe("the bot's emoji in Discord", () => {
  it("replaces hand-added emoji with its own set, then leaves it alone", async () => {
    const { bot, emoji, calls } = fakeBot([
      { id: "1", name: "check" },
      { id: "2", name: "rf_lock" },
    ]);
    await syncEmoji(bot);
    expect(emoji.map((e) => e.name).sort()).toEqual(
      [
        "rf_add",
        "rf_alarm",
        "rf_check",
        "rf_first",
        "rf_lock",
        "rf_party",
        "rf_remove",
        "rf_second",
        "rf_third",
        "rf_ticket",
        "rf_unlock",
        "rf_warning",
      ].sort(),
    );
    // An rf_ one we didn't upload is replaced, since it may be a different drawing.
    expect(emoji.some((e) => e.id === "1" || e.id === "2")).toBe(false);
    expect(icon("rf_check")).toMatch(/^<:rf_check:\d+>$/);

    calls.length = 0;
    await syncEmoji(bot);
    expect(calls).toEqual(["GET /applications/app/emojis"]);
  });
});
