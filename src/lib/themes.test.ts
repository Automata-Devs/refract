import { describe, expect, it } from "vitest";
import { PRESETS, TEMPLATE_CATEGORIES, TEMPLATES, applyPreset } from "./themes";
import { themeSchema } from "./validation/theme";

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

  it("every category has templates", () => {
    for (const c of TEMPLATE_CATEGORIES) expect(PRESETS.some((p) => p.category === c)).toBe(true);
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
