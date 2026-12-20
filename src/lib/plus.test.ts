import { describe, expect, it } from "vitest";
import { defaultTheme, readTheme, type Theme } from "./validation/theme";
import { isPlusFont, listFeatures, plusFeaturesIn, withoutPlus } from "./plus";

const fancy = (): Theme =>
  readTheme({
    ...defaultTheme,
    font: "pixel",
    background: {
      type: "media",
      key: "bg-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp",
      dim: 35,
      blur: 0,
    },
    banner: { key: "bn-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp" },
    music: { key: "au-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.mp3", title: "Song" },
    effects: {
      ...defaultTheme.effects,
      cursor: "ring",
      trail: "comet",
      name: "glitch",
      particles: "snow",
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
      "particles",
      "cursor",
      "cursor trail",
      "3D tilt",
      "spotlight",
      "uploaded background",
      "banner",
      "music",
    ]);
  });

  it("strips them all and leaves a free theme, keeping the free choices", () => {
    const t = { ...fancy(), accent: "#ff00aa", mode: "light" as const };
    const free = withoutPlus(t);
    expect(plusFeaturesIn(free)).toEqual([]);
    expect(free.accent).toBe("#ff00aa");
    expect(free.mode).toBe("light");
    expect(free.banner).toBeNull();
    expect(free.music).toBeNull();
    expect(free.background.type).not.toBe("media");
    // Still a valid theme.
    expect(readTheme(free)).toEqual(free);
  });

  it("keeps the four core fonts free", () => {
    expect(
      ["geist", "serif", "mono", "grotesk"].map((f) => isPlusFont(f as Theme["font"])),
    ).toEqual([false, false, false, false]);
    expect(isPlusFont("pixel")).toBe(true);
  });

  it("lists features in plain English", () => {
    expect(listFeatures(["font"])).toBe("font");
    expect(listFeatures(["font", "banner"])).toBe("font and banner");
    expect(listFeatures(["font", "banner", "music"])).toBe("font, banner and music");
  });
});
