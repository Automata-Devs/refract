import type { CSSProperties } from "react";
import { themeSchema, type Theme } from "./validation/theme";

/** Starting points. Picking a preset copies its values; users can then tweak any of them. */
export type PresetTheme = Omit<
  Theme,
  "preset" | "motion" | "style" | "effects" | "banner" | "music" | "enter"
> & {
  style?: Partial<Theme["style"]>;
  effects?: Partial<Theme["effects"]>;
};

export const TEMPLATE_CATEGORIES = ["dark", "light", "vivid", "minimal", "retro"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

type Preset = { id: string; name: string; category: TemplateCategory; theme: PresetTheme };

const grad = (from: string, to: string, angle = 160) =>
  ({ type: "gradient", from, to, angle }) as const;
const solid = (color: string) => ({ type: "solid", color }) as const;
const scene = (s: "aurora" | "nebula" | "grid" | "dusk") => ({ type: "scene", scene: s }) as const;

/**
 * Templates: complete looks (colours, type, layout and effects). Ids are stored on profiles, so
 * an id never changes or gets reused.
 */
export const PRESETS: Preset[] = [
  {
    id: "graphite",
    name: "Graphite",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#d4ff4f",
      font: "geist",
      background: scene("aurora"),
      button: "glass",
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#7cc4ff",
      font: "grotesk",
      background: scene("nebula"),
      button: "glass",
    },
  },
  {
    id: "cosmos",
    name: "Cosmos",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#a78bfa",
      font: "tech",
      background: scene("nebula"),
      button: "glass",
      style: { radius: 18, buttonShape: "pill" },
      effects: { particles: "stars", cursor: "ring", tilt: true },
    },
  },
  {
    id: "forest",
    name: "Forest",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#86efac",
      font: "serif",
      background: grad("#052e16", "#030806", 170),
      button: "glass",
      style: { spacing: "relaxed" },
      effects: { particles: "fireflies", avatarFrame: "accent" },
    },
  },
  {
    id: "ocean",
    name: "Deep sea",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#38bdf8",
      font: "rounded",
      background: grad("#082f49", "#020617", 180),
      button: "glass",
      style: { buttonShape: "pill" },
      effects: { particles: "bubbles", trail: "bubbles" },
    },
  },
  {
    id: "overcast",
    name: "Overcast",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#cbd5e1",
      font: "geist",
      background: grad("#1e293b", "#0b1120", 180),
      button: "glass",
      style: { blur: 32, cardOpacity: 40 },
      effects: { particles: "rain" },
    },
  },
  {
    id: "ember",
    name: "Ember",
    category: "dark",
    theme: {
      mode: "dark",
      accent: "#ff7a45",
      font: "serif",
      background: scene("dusk"),
      button: "solid",
    },
  },
  {
    id: "luxe",
    name: "Luxe",
    category: "minimal",
    theme: {
      mode: "dark",
      accent: "#d4af37",
      font: "elegant",
      background: solid("#0c0a09"),
      button: "outline",
      style: { layout: "full", buttonShape: "square", spacing: "relaxed", radius: 0 },
      effects: { avatarFrame: "accent", name: "glow" },
    },
  },
  {
    id: "noir",
    name: "Noir",
    category: "minimal",
    theme: {
      mode: "dark",
      accent: "#f5f5f5",
      font: "elegant",
      background: solid("#000000"),
      button: "outline",
      style: { layout: "minimal", buttonShape: "square", radius: 0, linkHover: "shine" },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "mono",
    name: "Mono",
    category: "minimal",
    theme: {
      mode: "light",
      accent: "#111111",
      font: "mono",
      background: solid("#ffffff"),
      button: "outline",
      style: {
        layout: "minimal",
        align: "left",
        spacing: "compact",
        buttonShape: "square",
        radius: 0,
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "studio",
    name: "Studio",
    category: "minimal",
    theme: {
      mode: "dark",
      accent: "#f97316",
      font: "grotesk",
      background: scene("grid"),
      button: "solid",
      style: { layout: "split", align: "left", radius: 10 },
      effects: { avatarShape: "rounded" },
    },
  },
  {
    id: "paper",
    name: "Paper",
    category: "light",
    theme: {
      mode: "light",
      accent: "#1f2937",
      font: "serif",
      background: solid("#f5f4f0"),
      button: "outline",
    },
  },
  {
    id: "sorbet",
    name: "Sorbet",
    category: "light",
    theme: {
      mode: "light",
      accent: "#e11d48",
      font: "rounded",
      background: grad("#ffe4e6", "#e0f2fe", 135),
      button: "solid",
    },
  },
  {
    id: "glacier",
    name: "Glacier",
    category: "light",
    theme: {
      mode: "light",
      accent: "#0369a1",
      font: "tech",
      background: grad("#e0f2fe", "#f8fafc", 180),
      button: "glass",
      style: { radius: 20 },
      effects: { particles: "snow" },
    },
  },
  {
    id: "sakura",
    name: "Sakura",
    category: "light",
    theme: {
      mode: "light",
      accent: "#be185d",
      font: "hand",
      background: grad("#fff1f2", "#fdf2f8", 160),
      button: "solid",
      style: { buttonShape: "pill", textSize: "lg" },
      effects: { particles: "petals", avatarFrame: "accent" },
    },
  },
  {
    id: "lavender",
    name: "Lavender",
    category: "light",
    theme: {
      mode: "light",
      accent: "#6d28d9",
      font: "rounded",
      background: grad("#ede9fe", "#fdf4ff", 150),
      button: "glass",
      style: { buttonShape: "pill", buttonShadow: "soft" },
      effects: { particles: "sparkles" },
    },
  },
  {
    id: "dune",
    name: "Dune",
    category: "light",
    theme: {
      mode: "light",
      accent: "#9a3412",
      font: "serif",
      background: grad("#fef3c7", "#fed7aa", 170),
      button: "solid",
      style: { layout: "full", spacing: "relaxed" },
    },
  },
  {
    id: "neon",
    name: "Neon",
    category: "vivid",
    theme: {
      mode: "dark",
      accent: "#22d3ee",
      font: "wide",
      background: grad("#0f0c29", "#302b63", 150),
      button: "solid",
      style: { buttonShadow: "glow", buttonShape: "pill", linkHover: "glow" },
      effects: { cursor: "glow", particles: "stars", name: "glow" },
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    category: "vivid",
    theme: {
      mode: "dark",
      accent: "#fbbf24",
      font: "condensed",
      background: grad("#7c2d12", "#3b0764", 180),
      button: "solid",
      style: { layout: "full", textSize: "lg" },
      effects: { name: "gradient" },
    },
  },
  {
    id: "brutal",
    name: "Brutal",
    category: "vivid",
    theme: {
      mode: "light",
      accent: "#ff3e00",
      font: "grotesk",
      background: solid("#f2f0e9"),
      button: "solid",
      style: { buttonShape: "square", buttonShadow: "hard", radius: 0, cardOpacity: 100, blur: 0 },
      effects: { avatarShape: "square", avatarFrame: "none" },
    },
  },
  {
    id: "candy",
    name: "Candy",
    category: "vivid",
    theme: {
      mode: "light",
      accent: "#db2777",
      font: "rounded",
      background: grad("#fce7f3", "#fef9c3", 135),
      button: "solid",
      style: { buttonShape: "pill", buttonShadow: "hard" },
      effects: { trail: "hearts", avatarFrame: "pulse" },
    },
  },
  {
    id: "arcade",
    name: "Arcade",
    category: "retro",
    theme: {
      mode: "dark",
      accent: "#ff4fd8",
      font: "pixel",
      background: grad("#1a0b2e", "#05060a", 160),
      button: "solid",
    },
  },
  {
    id: "synthwave",
    name: "Synthwave",
    category: "retro",
    theme: {
      mode: "dark",
      accent: "#ff2a6d",
      font: "retro",
      background: grad("#2b1055", "#0d0221", 180),
      button: "outline",
      style: { buttonShadow: "hard", buttonShape: "square", textSize: "sm" },
      effects: { name: "gradient", particles: "stars", cursor: "crosshair" },
    },
  },
  {
    id: "terminal",
    name: "Terminal",
    category: "retro",
    theme: {
      mode: "dark",
      accent: "#4ade80",
      font: "mono",
      background: scene("grid"),
      button: "outline",
    },
  },
  {
    id: "matrix",
    name: "Matrix",
    category: "retro",
    theme: {
      mode: "dark",
      accent: "#22c55e",
      font: "mono",
      background: solid("#000000"),
      button: "minimal",
      style: { align: "left", layout: "minimal" },
      effects: {
        name: "typewriter",
        particles: "rain",
        cursor: "crosshair",
        avatarFrame: "accent",
      },
    },
  },
];

export const FONT_LABELS: Record<Theme["font"], string> = {
  geist: "Geist",
  serif: "Instrument Serif",
  mono: "Geist Mono",
  grotesk: "Bricolage",
  rounded: "Nunito",
  pixel: "Pixelify",
  tech: "Space Grotesk",
  elegant: "Playfair",
  hand: "Caveat",
  retro: "Press Start",
  condensed: "Oswald",
  wide: "Unbounded",
};

export const FONT_VARS: Record<Theme["font"], string> = {
  geist: "var(--font-geist-sans)",
  serif: "var(--font-instrument-serif)",
  mono: "var(--font-geist-mono)",
  grotesk: "var(--font-bricolage)",
  rounded: "var(--font-nunito)",
  pixel: "var(--font-pixelify)",
  tech: "var(--font-tech)",
  elegant: "var(--font-elegant)",
  hand: "var(--font-hand)",
  retro: "var(--font-retro)",
  condensed: "var(--font-condensed)",
  wide: "var(--font-wide)",
};

/** Relative luminance, used to pick readable text on the accent colour. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Profile-scoped design tokens. Everything on a public page reads these variables, so a theme
 * is just a different set of values: no per-theme components or CSS.
 */
export function themeVars(theme: Theme): CSSProperties {
  const light = theme.mode === "light";
  const onAccent = luminance(theme.accent) > 0.4 ? "#07080a" : "#ffffff";
  const { style } = theme;
  const alpha = style.cardOpacity / 100;
  return {
    "--accent": theme.accent,
    "--on-accent": onAccent,
    "--p-text": light ? "#111418" : "#ebecee",
    "--p-muted": light ? "#4b535e" : "#a9afb8",
    "--p-faint": light ? "#5f6670" : "#8a919c",
    "--p-surface": light ? `rgb(255 255 255 / ${alpha + 0.17})` : `rgb(12 14 17 / ${alpha})`,
    "--p-item": light ? "rgb(255 255 255 / 0.7)" : "rgb(255 255 255 / 0.045)",
    "--p-item-hover": light ? "rgb(255 255 255 / 0.95)" : "rgb(255 255 255 / 0.08)",
    "--p-border": light ? "rgb(17 20 24 / 0.1)" : "rgb(255 255 255 / 0.09)",
    "--p-font": FONT_VARS[theme.font],
    "--glass-tint": "255 255 255",
    "--glass-blur": `${style.blur}px`,
    "--radius-pane": `${style.radius + 10}px`,
    "--p-radius": `${style.radius}px`,
    "--radius-control":
      style.buttonShape === "pill"
        ? "999px"
        : style.buttonShape === "square"
          ? "0px"
          : `${style.radius}px`,
    "--p-gap": { compact: "0.375rem", normal: "0.625rem", relaxed: "1rem" }[style.spacing],
    fontSize: { sm: "0.9375rem", md: "1rem", lg: "1.0625rem" }[style.textSize],
    colorScheme: light ? "light" : "dark",
  } as CSSProperties;
}

/** A preset applied on top of the defaults. Keeps what isn't a look: motion, banner, music, entry. */
export function applyPreset(
  id: string,
  t: PresetTheme,
  keep: Pick<Theme, "motion"> & Partial<Pick<Theme, "banner" | "music" | "enter">>,
): Theme {
  return themeSchema.parse({
    ...t,
    preset: id,
    motion: keep.motion,
    banner: keep.banner ?? null,
    music: keep.music ?? null,
    enter: keep.enter ?? {},
  });
}

/** A CSS background that stands in for a theme's backdrop in small previews. */
export function swatchBackground(t: Pick<Theme, "mode" | "accent" | "background">) {
  const bg = t.background;
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  const base = t.mode === "light" ? "#f5f4f0" : "#07080a";
  return `radial-gradient(120% 80% at 30% 0%, color-mix(in oklab, ${t.accent} 35%, transparent), transparent 60%), ${base}`;
}

/** Every template as a complete theme, for previews. */
export const TEMPLATES = PRESETS.map((p) => ({
  ...p,
  full: applyPreset(p.id, p.theme, { motion: true }),
}));
