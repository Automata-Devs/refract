import { describe, expect, it } from "vitest";
import { score, search, type SearchEntry } from "./search";

const entries: SearchEntry[] = [
  { title: "Settings", screen: "Settings", href: "/s" },
  { title: "Change password", screen: "Settings", href: "/s", find: "Password" },
  {
    title: "Two-step login",
    screen: "Settings",
    href: "/s",
    find: "Two-step login",
    keywords: ["2fa", "authenticator"],
  },
  {
    title: "Accent colour",
    screen: "Appearance",
    href: "/a",
    find: "Accent colour",
    keywords: ["color"],
  },
  { title: "Cursor", screen: "Appearance", href: "/a", find: "Cursor" },
  { title: "Cursor trail", screen: "Appearance", href: "/a", find: "Cursor trail" },
];
const titles = (q: string) => search(entries, q).map((e) => e.title);

describe("search", () => {
  it("matches word prefixes in titles, screens and keywords", () => {
    expect(titles("pass")).toEqual(["Change password"]);
    expect(titles("2fa")).toEqual(["Two-step login"]);
    expect(titles("color")).toEqual(["Accent colour"]);
    expect(titles("two step")).toEqual(["Two-step login"]);
  });

  it("needs every word to match", () => {
    expect(titles("cursor trail")).toEqual(["Cursor trail"]);
    expect(titles("cursor password")).toEqual([]);
  });

  it("puts exact titles first", () => {
    expect(titles("cursor")).toEqual(["Cursor", "Cursor trail"]);
  });

  it("ranks a screen above its settings when the screen is typed", () => {
    expect(titles("settings")[0]).toBe("Settings");
  });

  it("ignores case, accents and punctuation, and nothing matches an empty query", () => {
    expect(titles("ACCÉNT")).toEqual(["Accent colour"]);
    expect(score(entries[0]!, "   ")).toBe(0);
    expect(titles("zzz")).toEqual([]);
  });

  it("does not match in the middle of a word", () => {
    expect(titles("word")).toEqual([]);
  });
});
