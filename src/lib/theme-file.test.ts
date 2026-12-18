import { describe, expect, it } from "vitest";
import { parseThemeFile, themeFile, themeFileName, withoutMedia } from "./theme-file";
import { TEMPLATES } from "./themes";
import { defaultTheme } from "./validation/theme";

const neon = TEMPLATES.find((t) => t.id === "neon")!.full;
const bg = "bg-11111111-1111-4111-8111-111111111111.webp";
const bn = "bn-22222222-2222-4222-8222-222222222222.webp";
const au = "au-33333333-3333-4333-8333-333333333333.mp3";

describe("theme files", () => {
  it("round-trips an exported theme", () => {
    const text = JSON.stringify(themeFile("Night drive", neon));
    expect(parseThemeFile(text)).toEqual({ ok: true, name: "Night drive", theme: neon });
  });

  it("accepts a bare theme object and names it", () => {
    const res = parseThemeFile(JSON.stringify(neon));
    expect(res).toMatchObject({ ok: true, name: "Imported theme" });
  });

  it("refuses things that aren't themes", () => {
    expect(parseThemeFile("not json").ok).toBe(false);
    expect(parseThemeFile('{"hello":1}').ok).toBe(false);
    expect(parseThemeFile("[]").ok).toBe(false);
    expect(parseThemeFile(JSON.stringify({ ...neon, accent: "red" })).ok).toBe(false);
    expect(parseThemeFile("x".repeat(20_000)).ok).toBe(false);
  });

  it("cleans up a too-long name", () => {
    const res = parseThemeFile(JSON.stringify(themeFile("x".repeat(80), neon)));
    expect(res).toMatchObject({ ok: true, name: "Imported theme" });
  });

  it("drops files the importer can't use, keeping the rest", () => {
    const theme = {
      ...defaultTheme,
      background: { type: "media" as const, key: bg, dim: 35, blur: 0 },
      banner: { key: bn },
      music: { key: au, title: "x" },
    };
    const all = withoutMedia(theme, () => false);
    expect(all.removed).toBe(3);
    expect(all.theme).toMatchObject({ background: { type: "scene" }, banner: null, music: null });
    const some = withoutMedia(theme, (k) => k === bn);
    expect(some.removed).toBe(2);
    expect(some.theme.banner).toEqual({ key: bn });
  });

  it("names downloads safely", () => {
    expect(themeFileName("Night Drive! 2")).toBe("refract-theme-night-drive-2.json");
    expect(themeFileName("☆☆")).toBe("refract-theme-custom.json");
  });
});
