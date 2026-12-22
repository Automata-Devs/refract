import { describe, expect, it } from "vitest";
import { profileExtrasSchema, readBadges, readExtras } from "./details";

describe("profile extras", () => {
  it("fills defaults for empty and old rows", () => {
    expect(readExtras({})).toEqual({
      pronouns: "",
      location: "",
      status: { emoji: "", text: "" },
      showViews: false,
      showUid: true,
      showDiscord: false,
      sensitive: false,
      hideBranding: false,
      hideFromSearch: false,
      shareTitle: "",
      shareText: "",
      shareImage: "card",
      discordId: "",
      lastfm: "",
      hiddenBadges: [],
    });
    expect(readExtras(null).status.text).toBe("");
  });

  it("accepts one emoji, including combined ones, and nothing else", () => {
    for (const e of ["🎧", "👩🏽‍💻", "🏳️‍🌈", "❤️"]) {
      expect(profileExtrasSchema.safeParse({ status: { emoji: e } }).success, e).toBe(true);
    }
    for (const e of ["🎧🎧", "a", ":)", "<b>"]) {
      expect(profileExtrasSchema.safeParse({ status: { emoji: e } }).success, e).toBe(false);
    }
  });

  it("validates integration ids", () => {
    expect(profileExtrasSchema.safeParse({ discordId: "123" }).success).toBe(false);
    expect(profileExtrasSchema.safeParse({ discordId: "94490510688792576" }).success).toBe(true);
    expect(profileExtrasSchema.safeParse({ lastfm: "rj" }).success).toBe(true);
    expect(profileExtrasSchema.safeParse({ lastfm: "../etc" }).success).toBe(false);
  });

  it("drops a broken stored field without losing the others", () => {
    expect(readExtras({ pronouns: "she/her", discordId: "nope" })).toMatchObject({
      pronouns: "she/her",
      discordId: "",
    });
  });

  it("strips control and bidi characters and limits length", () => {
    expect(profileExtrasSchema.parse({ location: "Amster\u202edam" }).location).toBe("Amsterdam");
    expect(profileExtrasSchema.safeParse({ pronouns: "x".repeat(25) }).success).toBe(false);
  });

  it("only keeps badges staff can give", () => {
    expect(readBadges(["verified", "nope", "developer"])).toEqual(["developer", "verified"]);
    // Team and earned badges come from the role and the page, never from storage.
    expect(readBadges(["founder", "staff", "early", "views1k", "tester"])).toEqual(["tester"]);
    expect(readBadges("tester")).toEqual([]);
  });
});
