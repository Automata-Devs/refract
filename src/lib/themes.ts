import type { CSSProperties } from "react";
import { themeSchema, type Theme } from "./validation/theme";

/** Starting points. Picking a preset copies its values; users can then tweak any of them. */
export type PresetTheme = Omit<
  Theme,
  "preset" | "motion" | "style" | "effects" | "banner" | "music"
> & {
  style?: Partial<Theme["style"]>;
  effects?: Partial<Theme["effects"]>;
};

export const PRESETS: { id: string; name: string; theme: PresetTheme }[] = [
  {
    id: "graphite",
    name: "Graphite",
    theme: {
      mode: "dark",
      accent: "#d4ff4f",
      font: "geist",
      background: { type: "scene", scene: "aurora" },
      button: "glass",
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    theme: {
      mode: "dark",
      accent: "#7cc4ff",
      font: "grotesk",
      background: { type: "scene", scene: "nebula" },
      button: "glass",
    },
  },
  {
    id: "ember",
    name: "Ember",
    theme: {
      mode: "dark",
      accent: "#ff7a45",
      font: "serif",
      background: { type: "scene", scene: "dusk" },
      button: "solid",
    },
  },
  {
    id: "terminal",
    name: "Terminal",
    theme: {
      mode: "dark",
      accent: "#4ade80",
      font: "mono",
      background: { type: "scene", scene: "grid" },
      button: "outline",
    },
  },
  {
    id: "arcade",
    name: "Arcade",
    theme: {
      mode: "dark",
      accent: "#ff4fd8",
      font: "pixel",
      background: { type: "gradient", from: "#1a0b2e", to: "#05060a", angle: 160 },
      button: "solid",
    },
  },
  {
    id: "paper",
    name: "Paper",
    theme: {
      mode: "light",
      accent: "#1f2937",
      font: "serif",
      background: { type: "solid", color: "#f5f4f0" },
      button: "outline",
    },
  },
  {
    id: "sorbet",
    name: "Sorbet",
    theme: {
      mode: "light",
      accent: "#e11d48",
      font: "rounded",
      background: { type: "gradient", from: "#ffe4e6", to: "#e0f2fe", angle: 135 },
      button: "solid",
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

/** A preset applied on top of the defaults. Keeps what isn't a look: motion, banner, music. */
export function applyPreset(
  id: string,
  t: PresetTheme,
  keep: Pick<Theme, "motion"> & Partial<Pick<Theme, "banner" | "music">>,
): Theme {
  return themeSchema.parse({
    ...t,
    preset: id,
    motion: keep.motion,
    banner: keep.banner ?? null,
    music: keep.music ?? null,
  });
}
