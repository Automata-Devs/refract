import { describe, expect, it } from "vitest";
import { contrast } from "./color";
import { plusFeaturesIn } from "./plus";
import { refractions } from "./refract";
import { applyPreset, AUDIENCES, nameEms, PRESETS, TEMPLATES } from "./themes";
import { defaultTheme, themeSchema } from "./validation/theme";

describe("templates", () => {
  it("offers at least 20, with unique ids that fit the stored field", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(20);
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(32);
  });

  it("keeps the ids existing pages already store", () => {
    const ids = PRESETS.map((p) => p.id);
    for (const id of ["graphite", "midnight", "ember", "terminal", "arcade", "paper", "sorbet"]) {
      expect(ids).toContain(id);
    }
  });

  it("every template is a valid theme exactly as written (no silent fallbacks)", () => {
    for (const t of TEMPLATES) {
      expect(themeSchema.parse(t.full)).toEqual(t.full);
      expect(t.full.preset).toBe(t.id);
      // Fields a template sets must survive parsing unchanged.
      for (const [k, v] of Object.entries(t.theme.style ?? {})) {
        expect(t.full.style[k as keyof typeof t.full.style], `${t.id}.style.${k}`).toBe(v);
      }
      for (const [k, v] of Object.entries(t.theme.effects ?? {})) {
        expect(t.full.effects[k as keyof typeof t.full.effects], `${t.id}.effects.${k}`).toBe(v);
      }
    }
  });

  it("offers everyone a real choice, and a free one", () => {
    for (const a of AUDIENCES) {
      const mine = TEMPLATES.filter((t) => t.for.includes(a));
      expect(mine.length, a).toBeGreaterThanOrEqual(5);
      expect(
        mine.some((t) => !plusFeaturesIn(t.full).length),
        a,
      ).toBe(true);
    }
  });

  it("text colours a template sets are readable on its flat backgrounds", () => {
    for (const { id, full } of TEMPLATES) {
      const bg = full.background;
      const behind =
        bg.type === "gradient" ? [bg.from, bg.to] : "color" in bg ? [bg.color] : ([] as string[]);
      if (!full.style.text) continue;
      for (const c of behind) {
        expect(contrast(full.style.text, c), `${id} on ${c}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("applying a template keeps banner, music and the motion setting", () => {
    const banner = { key: "bn-00000000-0000-4000-8000-000000000000.webp" };
    const music = { key: "au-00000000-0000-4000-8000-000000000000.mp3", title: "Theme" };
    const t = applyPreset("neon", PRESETS.find((p) => p.id === "neon")!.theme, {
      motion: false,
      banner,
      music,
    });
    expect(t).toMatchObject({ preset: "neon", motion: false, banner, music });
  });
});

describe("refracting a page", () => {
  const banner = { key: "bn-00000000-0000-4000-8000-000000000000.webp" };
  const current = { ...defaultTheme, motion: false, banner };

  it("gives three different, valid looks every turn and keeps what isn't a look", () => {
    for (let turn = 0; turn < 60; turn++) {
      const looks = refractions(current, turn, { plus: true, photo: true });
      expect(looks).toHaveLength(3);
      expect(new Set(looks.map((l) => l.name)).size).toBe(3);
      for (const { theme } of looks) {
        expect(themeSchema.parse(theme)).toEqual(theme);
        expect(theme).toMatchObject({ preset: "custom", motion: false, banner });
      }
    }
  });

  it("only offers free looks to a free account, and no photo page without a photo", () => {
    for (let turn = 0; turn < 60; turn++) {
      for (const { theme, name } of refractions(defaultTheme, turn, {
        plus: false,
        photo: false,
      })) {
        expect(plusFeaturesIn(theme), `${turn}: ${name}`).toEqual([]);
        expect(theme.style.layout).not.toBe("cover");
      }
    }
  });
});

describe("name width", () => {
  const theme = TEMPLATES.find((t) => t.id === "headliner")!.full;
  it("follows the letters of the longest word", () => {
    expect(nameEms("Mimi Moreno", theme)).toBe(nameEms("Moreno", theme));
    expect(nameEms("Illil", theme)).toBeLessThan(nameEms("Momom", theme));
    expect(nameEms("Zoë", theme)).toBe(nameEms("Zoe", theme));
  });
  it("counts capitals when the look sets the name in capitals", () => {
    const upper = { ...theme, style: { ...theme.style, nameCase: "upper" as const } };
    const typed = { ...theme, style: { ...theme.style, nameCase: "none" as const } };
    expect(nameEms("moreno", upper)).toBeGreaterThan(nameEms("moreno", typed));
  });
});
