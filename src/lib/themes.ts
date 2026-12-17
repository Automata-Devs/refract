import type { CSSProperties } from "react";
import type { Theme } from "./validation/theme";

/** Starting points. Picking a preset copies its values; users can then tweak any of them. */
export const PRESETS: { id: string; name: string; theme: Omit<Theme, "preset" | "motion"> }[] = [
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
};

export const FONT_VARS: Record<Theme["font"], string> = {
  geist: "var(--font-geist-sans)",
  serif: "var(--font-instrument-serif)",
  mono: "var(--font-geist-mono)",
  grotesk: "var(--font-bricolage)",
  rounded: "var(--font-nunito)",
  pixel: "var(--font-pixelify)",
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
  return {
    "--accent": theme.accent,
    "--on-accent": onAccent,
    "--p-text": light ? "#111418" : "#ebecee",
    "--p-muted": light ? "#4b535e" : "#a9afb8",
    "--p-faint": light ? "#7c8490" : "#7c8490",
    "--p-surface": light ? "rgb(255 255 255 / 0.72)" : "rgb(12 14 17 / 0.55)",
    "--p-item": light ? "rgb(255 255 255 / 0.7)" : "rgb(255 255 255 / 0.045)",
    "--p-item-hover": light ? "rgb(255 255 255 / 0.95)" : "rgb(255 255 255 / 0.08)",
    "--p-border": light ? "rgb(17 20 24 / 0.1)" : "rgb(255 255 255 / 0.09)",
    "--p-font": FONT_VARS[theme.font],
    "--glass-tint": light ? "255 255 255" : "255 255 255",
    colorScheme: light ? "light" : "dark",
  } as CSSProperties;
}
