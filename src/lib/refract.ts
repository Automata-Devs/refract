import { applyPreset, PRESETS, TEMPLATES, type Preset } from "./themes";
import { plusFeaturesIn, withoutPlus } from "./plus";
import type { Theme } from "./validation/theme";

export type Refraction = { name: string; theme: Theme };

/**
 * One page, several ways: takes the structure of one template (layout, type, buttons) and the
 * colours of another. Only templates whose type and layout hold up with other colours are used
 * as structures, one from each family, so the choices never look alike.
 */
const STRUCTURES: string[][] = [
  // Big words
  ["headliner", "sunprint", "sunset", "gallery", "luxe", "riso"],
  // Lists and quiet pages
  ["changelog", "setlist", "letterhead", "kernel", "noir", "mono"],
  // Tiles, panels and pictures
  ["onair", "plaza", "linernotes", "keycap", "studio", "brutal"],
];
const COLOURS: Record<"dark" | "light" | "vivid", string[]> = {
  dark: ["midnight", "luxe", "forest", "onair", "changelog", "ocean", "noir", "neon"],
  light: ["plaza", "letterhead", "sunprint", "studio", "glacier", "gallery", "paper", "dune"],
  vivid: ["riso", "headliner", "sunset", "candy", "scrapbook", "brutal", "sakura", "keycap"],
};

const preset = (id: string): Preset => {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`No template called ${id}`);
  return p;
};
const pick = <T>(list: T[], n: number) => list[((n % list.length) + list.length) % list.length];

export function refractions(
  current: Theme,
  turn: number,
  { plus, photo }: { plus: boolean; photo: boolean },
): Refraction[] {
  // Each turn shifts which kind of colours goes with which kind of page.
  const kinds = (["dark", "vivid", "light"] as const).map((_, i, all) => pick([...all], i + turn));
  return STRUCTURES.map((family, i) => {
    const usable = family.filter((id) => {
      const { full } = TEMPLATES.find((t) => t.id === id)!;
      if (full.style.layout === "cover" && !photo) return false;
      return plus || !plusFeaturesIn(full).length;
    });
    // Every template in a family can need Prism; its type then falls back to a free font.
    const base = preset(pick(usable.length ? usable : family, turn + i));
    const palette = COLOURS[kinds[i]].filter((id) => id !== base.id);
    const from = preset(pick(palette, turn * 3 + i * 2));
    const a = applyPreset(base.id, base.theme, current);
    const b = applyPreset(from.id, from.theme, current);
    const theme: Theme = {
      ...a,
      preset: "custom",
      mode: b.mode,
      accent: b.accent,
      background: b.background,
      style: { ...a.style, text: b.style.text },
    };
    return {
      name: `${base.name} in ${from.name} colours`,
      theme: plus ? theme : { ...withoutPlus(theme), banner: a.banner, music: a.music },
    };
  });
}
