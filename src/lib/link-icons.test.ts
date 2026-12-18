import { describe, expect, it } from "vitest";
import { isEmoji, linkIconSchema, readLinkIcon } from "./link-icons";

describe("isEmoji", () => {
  it.each(["🎧", "❤️", "👍🏽", "🇳🇱", "👩‍💻", "🏳️‍🌈", "#️⃣"])("accepts %s", (e) => {
    expect(isEmoji(e)).toBe(true);
  });
  it.each(["", "a", "hi", "🎧🎧", "🎧 x", "<b>", "1", "\u202e🎧"])("rejects %j", (e) => {
    expect(isEmoji(e)).toBe(false);
  });
});

describe("linkIconSchema", () => {
  it("only takes known symbols", () => {
    expect(linkIconSchema.safeParse({ kind: "symbol", name: "rocket" }).success).toBe(true);
    expect(linkIconSchema.safeParse({ kind: "symbol", name: "skull" }).success).toBe(false);
  });
  it("trims emoji", () => {
    expect(linkIconSchema.parse({ kind: "emoji", value: " 🎧 " })).toEqual({
      kind: "emoji",
      value: "🎧",
    });
  });
});

describe("readLinkIcon", () => {
  it("falls back to automatic", () => {
    expect(readLinkIcon(undefined)).toEqual({ kind: "auto" });
    expect(readLinkIcon({ lock: { type: "age" } })).toEqual({ kind: "auto" });
    expect(readLinkIcon({ icon: { kind: "emoji", value: "nope" } })).toEqual({ kind: "auto" });
  });
  it("reads a stored icon", () => {
    expect(readLinkIcon({ icon: { kind: "none" } })).toEqual({ kind: "none" });
  });
});
