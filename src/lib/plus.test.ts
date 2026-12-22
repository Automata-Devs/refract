import { historyLabel } from "@/config/plans";
import { profileExtrasSchema } from "@/lib/validation/details";
import { describe, expect, it } from "vitest";
import { defaultTheme, readTheme, type Theme } from "./validation/theme";
import {
  FREE_EFFECTS,
  FREE_FONTS,
  isPlusFont,
  isPlusMedia,
  listFeatures,
  plusFeaturesIn,
  withoutPlus,
  withoutPlusExtras,
} from "./plus";

const fancy = (): Theme =>
  readTheme({
    ...defaultTheme,
    font: "pixel",
    background: {
      type: "media",
      key: "bg-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.mp4",
      dim: 35,
      blur: 0,
    },
    banner: { key: "bn-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp" },
    cursor: { key: "cu-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png" },
    music: { key: "au-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.mp3", title: "Song" },
    effects: {
      ...defaultTheme.effects,
      cursor: "ring",
      trail: "comet",
      name: "glitch",
      bio: "typewriter",
      particles: "fireflies",
      tilt: true,
      spotlight: true,
    },
  });

describe("Refract Prism theme features", () => {
  it("the default theme is entirely free", () => {
    expect(plusFeaturesIn(defaultTheme)).toEqual([]);
    expect(withoutPlus(defaultTheme)).toEqual(defaultTheme);
  });

  it("names every premium part a theme uses", () => {
    expect(plusFeaturesIn(fancy())).toEqual([
      "font",
      "name effect",
      "typed bio",
      "particles",
      "cursor",
      "cursor trail",
      "3D tilt",
      "spotlight",
      "moving background",
      "music",
    ]);
  });

  it("strips them all and leaves a free theme, keeping the free choices", () => {
    const t = { ...fancy(), accent: "#ff00aa", mode: "light" as const };
    const free = withoutPlus(t);
    expect(plusFeaturesIn(free)).toEqual([]);
    expect(free.accent).toBe("#ff00aa");
    expect(free.mode).toBe("light");
    expect(free.banner).toEqual(t.banner);
    expect(free.cursor).toBeNull();
    expect(free.music).toBeNull();
    expect(free.background.type).not.toBe("media");
    // Still a valid theme.
    expect(readTheme(free)).toEqual(free);
  });

  it("leaves a free page its banner, background picture and simple effects", () => {
    const t = readTheme({
      ...defaultTheme,
      font: "rounded",
      background: { type: "media", key: "bg-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp" },
      banner: { key: "bn-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.gif" },
      effects: { cursor: "dot", name: "glow", particles: "snow" },
    });
    expect(plusFeaturesIn(t)).toEqual([]);
    expect(withoutPlus(t)).toEqual(t);
    // Taking a paid part away leaves the free ones next to it alone.
    const trail = { ...t, effects: { ...t.effects, trail: "comet" as const } };
    expect(withoutPlus(trail)).toEqual(t);
  });

  it("knows which uploads need Prism", () => {
    const paid = ["bg-x.gif", "bg-x.mp4", "bg-x.webm", "au-x.mp3", "cu-x.png"];
    const free = ["bg-x.webp", "bg-x.jpg", "bn-x.gif", "im-x.gif", "av-x.webp"];
    expect(paid.filter((k) => !isPlusMedia(k))).toEqual([]);
    expect(free.filter(isPlusMedia)).toEqual([]);
  });

  it("every free font and effect is a real option, and the first effect is off", () => {
    for (const f of FREE_FONTS) expect(isPlusFont(f)).toBe(false);
    expect(isPlusFont("pixel")).toBe(true);
    for (const [key, values] of Object.entries(FREE_EFFECTS)) {
      const fx = defaultTheme.effects as Record<string, unknown>;
      expect(values[0]).toBe(fx[key]);
      for (const v of values)
        expect(readTheme({ effects: { [key]: v } }).effects).toMatchObject({ [key]: v });
    }
  });

  it("lists features in plain English", () => {
    expect(listFeatures(["font"])).toBe("font");
    expect(listFeatures(["font", "banner"])).toBe("font and banner");
    expect(listFeatures(["font", "banner", "music"])).toBe("font, banner and music");
  });
});

describe("withoutPlusExtras", () => {
  it("turns the Prism page extras off and keeps the rest", () => {
    const x = {
      ...profileExtrasSchema.parse({}),
      hideFromSearch: true,
      hideBranding: true,
      shareTitle: "Hi",
      shareText: "Text",
      shareImage: "avatar" as const,
    };
    const out = withoutPlusExtras(x);
    expect(out).toMatchObject({ hideFromSearch: true, hideBranding: false, shareTitle: "" });
    expect(out.shareText).toBe("");
    expect(out.shareImage).toBe("card");
  });

  it("drops a stored page password when reading extras", () => {
    const read = profileExtrasSchema.parse({ lock: { type: "password", salt: "s", hash: "h" } });
    expect(JSON.stringify(read)).not.toContain("hash");
  });
});

describe("historyLabel", () => {
  it("says a year for Prism and days for free", () => {
    expect(historyLabel("plus")).toBe("1 year");
    expect(historyLabel("free")).toBe("30 days");
  });
});
