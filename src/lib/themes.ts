import type { CSSProperties } from "react";
import { patternSwatch } from "./pattern";
import { contrast, mix, readableOn, readableQuiet } from "./color";
import { themeSchema, type Theme } from "./validation/theme";

/** Starting points. Picking a preset copies its values; users can then tweak any of them. */
export type PresetTheme = Omit<
  Theme,
  "preset" | "motion" | "style" | "effects" | "banner" | "cursor" | "music" | "enter"
> & {
  style?: Partial<Theme["style"]>;
  effects?: Partial<Theme["effects"]>;
};

/** Who a template was made for. Only used to filter the library; it isn't stored. */
export const AUDIENCES = ["music", "streaming", "code", "art", "business", "personal"] as const;
export type Audience = (typeof AUDIENCES)[number];

export type Preset = { id: string; name: string; for: Audience[]; theme: PresetTheme };

const grad = (from: string, to: string, angle = 160) =>
  ({ type: "gradient", from, to, angle }) as const;
const solid = (color: string) => ({ type: "solid", color }) as const;
const pattern = (
  kind: Extract<Theme["background"], { type: "pattern" }>["pattern"],
  color: string,
  ink: string,
  scale: number,
) => ({ type: "pattern", pattern: kind, color, ink, scale }) as const;
const scene = (s: "aurora" | "nebula" | "grid" | "dusk") => ({ type: "scene", scene: s }) as const;

/**
 * Templates: complete looks (colours, type, layout and effects). Ids are stored on profiles, so
 * an id never changes or gets reused. Picking one copies its values, so improving a template here
 * never changes a page that already uses it.
 */
export const PRESETS: Preset[] = [
  {
    id: "headliner",
    name: "Headliner",
    for: ["music"],
    theme: {
      mode: "dark",
      accent: "#ffd84d",
      font: "geist",
      background: solid("#b8260f"),
      button: "minimal",
      style: {
        layout: "poster",
        align: "left",
        heading: "grotesk",
        nameCase: "upper",
        sections: "rule",
        text: "#fff4e4",
        entrance: "slide",
        radius: 4,
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "linernotes",
    name: "Liner notes",
    for: ["music", "art"],
    theme: {
      mode: "dark",
      accent: "#e8b45a",
      font: "geist",
      background: solid("#171210"),
      button: "minimal",
      style: {
        layout: "cover",
        align: "left",
        heading: "serif",
        nameSize: "xl",
        sections: "plain",
        text: "#f6ecdd",
        entrance: "focus",
        radius: 6,
      },
      effects: { avatarFrame: "none" },
    },
  },
  {
    id: "setlist",
    name: "Setlist",
    for: ["music"],
    theme: {
      mode: "light",
      accent: "#111111",
      font: "mono",
      background: pattern("halftone", "#f3c613", "#dfa900", 18),
      button: "ink",
      style: {
        layout: "poster",
        align: "left",
        heading: "condensed",
        nameCase: "upper",
        sections: "big",
        text: "#15120a",
        buttonShape: "square",
        radius: 0,
        entrance: "cascade",
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "onair",
    name: "On air",
    for: ["streaming"],
    theme: {
      mode: "dark",
      accent: "#ff7aa2",
      font: "geist",
      background: pattern("stripes", "#1a1038", "#21154a", 44),
      button: "glass",
      style: {
        layout: "bento",
        surface: "flat",
        heading: "grotesk",
        nameSize: "lg",
        sections: "plain",
        cardOpacity: 70,
        blur: 0,
        radius: 16,
        entrance: "cascade",
      },
      effects: { avatarShape: "rounded", avatarFrame: "accent" },
    },
  },
  {
    id: "respawn",
    name: "Respawn",
    for: ["streaming"],
    theme: {
      mode: "dark",
      accent: "#6fe3f2",
      font: "tech",
      background: grad("#0a2233", "#050a12", 180),
      button: "fill",
      style: {
        layout: "cover",
        heading: "wide",
        nameCase: "upper",
        sections: "plain",
        buttonShape: "square",
        radius: 4,
        linkHover: "shine",
        entrance: "focus",
      },
      effects: { avatarFrame: "none", particles: "sparkles" },
    },
  },
  {
    id: "keycap",
    name: "Keycap",
    for: ["streaming", "code", "personal"],
    theme: {
      mode: "dark",
      accent: "#f08a4b",
      font: "grotesk",
      background: solid("#262a38"),
      button: "raised",
      style: {
        layout: "full",
        nameSize: "lg",
        sections: "plain",
        radius: 12,
        linkHover: "none",
        spacing: "relaxed",
      },
      effects: { avatarShape: "rounded", avatarFrame: "accent" },
    },
  },
  {
    id: "changelog",
    name: "Changelog",
    for: ["code"],
    theme: {
      mode: "light",
      accent: "#1f56d8",
      font: "geist",
      background: solid("#fbfbfa"),
      button: "minimal",
      style: {
        layout: "index",
        align: "left",
        sections: "plain",
        nameSize: "lg",
        radius: 8,
        entrance: "none",
      },
      effects: { avatarFrame: "none", avatarShape: "rounded" },
    },
  },
  {
    id: "kernel",
    name: "Kernel",
    for: ["code"],
    theme: {
      mode: "dark",
      accent: "#f0b429",
      font: "mono",
      background: solid("#12161b"),
      button: "minimal",
      style: {
        layout: "index",
        align: "left",
        sections: "plain",
        textSize: "sm",
        radius: 4,
        text: "#e7e3d8",
        entrance: "cascade",
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "gallery",
    name: "Gallery wall",
    for: ["art", "business"],
    theme: {
      mode: "light",
      accent: "#1a1a1a",
      font: "geist",
      background: solid("#ffffff"),
      button: "outline",
      style: {
        layout: "bento",
        surface: "flat",
        align: "left",
        heading: "serif",
        nameSize: "xl",
        sections: "big",
        cardOpacity: 0,
        blur: 0,
        radius: 2,
        linkHover: "none",
        entrance: "focus",
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "riso",
    name: "Riso print",
    for: ["art", "personal"],
    theme: {
      mode: "light",
      accent: "#1c43b9",
      font: "grotesk",
      background: pattern("halftone", "#f6efe2", "#ffb9a3", 16),
      button: "ink",
      style: {
        layout: "full",
        nameSize: "xl",
        nameCase: "lower",
        sections: "big",
        text: "#1b2350",
        buttonShape: "pill",
        entrance: "cascade",
      },
      effects: { avatarFrame: "accent" },
    },
  },
  {
    id: "sunprint",
    name: "Sun print",
    for: ["art", "music"],
    theme: {
      mode: "dark",
      accent: "#ffffff",
      font: "geist",
      background: grad("#12409e", "#0a2a72", 180),
      button: "minimal",
      style: {
        layout: "poster",
        align: "left",
        heading: "serif",
        sections: "rule",
        text: "#eaf2ff",
        entrance: "focus",
        radius: 2,
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "plaza",
    name: "Plaza",
    for: ["business"],
    theme: {
      mode: "dark",
      accent: "#f0b957",
      font: "geist",
      background: solid("#123c30"),
      button: "fill",
      style: {
        layout: "split",
        surface: "flat",
        align: "left",
        heading: "serif",
        nameSize: "xl",
        sections: "plain",
        text: "#f5ecd9",
        cardOpacity: 0,
        blur: 0,
        radius: 10,
      },
      effects: { avatarShape: "rounded", avatarFrame: "none" },
    },
  },
  {
    id: "letterhead",
    name: "Letterhead",
    for: ["business", "code"],
    theme: {
      mode: "light",
      accent: "#123a63",
      font: "geist",
      background: solid("#e6ebf0"),
      button: "ink",
      style: {
        layout: "card",
        surface: "flat",
        align: "left",
        nameSize: "lg",
        sections: "rule",
        cardOpacity: 83,
        blur: 0,
        radius: 8,
        linkHover: "none",
      },
      effects: { avatarFrame: "none", avatarShape: "rounded" },
    },
  },
  {
    id: "scrapbook",
    name: "Scrapbook",
    for: ["personal", "art"],
    theme: {
      mode: "light",
      accent: "#ffcb3d",
      font: "rounded",
      background: pattern("paper", "#fffdf6", "#d5e3f2", 24),
      button: "raised",
      style: {
        layout: "full",
        heading: "hand",
        nameSize: "xl",
        sections: "big",
        radius: 16,
        spacing: "relaxed",
        linkHover: "none",
      },
      effects: { avatarFrame: "accent" },
    },
  },
  {
    id: "graphite",
    name: "Graphite",
    for: ["personal", "streaming"],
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
    for: ["personal", "code"],
    theme: {
      mode: "dark",
      accent: "#7cc4ff",
      font: "grotesk",
      background: scene("nebula"),
      button: "glass",
      style: { nameSize: "lg", sections: "plain" },
    },
  },
  {
    id: "cosmos",
    name: "Cosmos",
    for: ["streaming", "personal"],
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
    for: ["personal", "art"],
    theme: {
      mode: "dark",
      accent: "#86efac",
      font: "serif",
      background: grad("#052e16", "#030806", 170),
      button: "glass",
      style: { heading: "serif", nameSize: "lg", spacing: "relaxed" },
      effects: { particles: "fireflies", avatarFrame: "accent" },
    },
  },
  {
    id: "ocean",
    name: "Deep sea",
    for: ["streaming", "personal"],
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
    for: ["music", "personal"],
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
    for: ["music", "personal"],
    theme: {
      mode: "dark",
      accent: "#ff7a45",
      font: "serif",
      background: scene("dusk"),
      button: "solid",
      style: { heading: "serif", nameSize: "xl" },
    },
  },
  {
    id: "luxe",
    name: "Luxe",
    for: ["business", "art"],
    theme: {
      mode: "dark",
      accent: "#d4af37",
      font: "elegant",
      background: solid("#0c0a09"),
      button: "outline",
      style: {
        layout: "full",
        buttonShape: "square",
        spacing: "relaxed",
        radius: 0,
        sections: "rule",
        nameSize: "xl",
      },
      effects: { avatarFrame: "accent", name: "glow" },
    },
  },
  {
    id: "noir",
    name: "Noir",
    for: ["art", "business"],
    theme: {
      mode: "dark",
      accent: "#f5f5f5",
      font: "elegant",
      background: solid("#000000"),
      button: "outline",
      style: {
        layout: "minimal",
        buttonShape: "square",
        radius: 0,
        linkHover: "shine",
        nameSize: "xl",
        sections: "plain",
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "mono",
    name: "Mono",
    for: ["code", "business"],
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
        sections: "rule",
      },
      effects: { avatarFrame: "none", avatarShape: "square" },
    },
  },
  {
    id: "studio",
    name: "Studio",
    for: ["business", "art"],
    theme: {
      mode: "dark",
      accent: "#f97316",
      font: "grotesk",
      background: scene("grid"),
      button: "fill",
      style: {
        layout: "split",
        align: "left",
        radius: 10,
        surface: "flat",
        sections: "plain",
        nameSize: "lg",
      },
      effects: { avatarShape: "rounded" },
    },
  },
  {
    id: "paper",
    name: "Paper",
    for: ["business", "personal"],
    theme: {
      mode: "light",
      accent: "#1f2937",
      font: "geist",
      background: solid("#f5f4f0"),
      button: "outline",
      style: { heading: "serif", nameSize: "xl", surface: "flat", sections: "rule", radius: 6 },
      effects: { avatarFrame: "none" },
    },
  },
  {
    id: "sorbet",
    name: "Sorbet",
    for: ["personal", "art"],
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
    for: ["personal", "business"],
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
    for: ["personal", "art"],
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
    for: ["personal", "streaming"],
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
    for: ["business", "personal"],
    theme: {
      mode: "light",
      accent: "#9a3412",
      font: "serif",
      background: grad("#fef3c7", "#fed7aa", 170),
      button: "solid",
      style: { layout: "full", heading: "serif", nameSize: "xl", spacing: "relaxed" },
    },
  },
  {
    id: "neon",
    name: "Neon",
    for: ["streaming", "music"],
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
    for: ["music"],
    theme: {
      mode: "dark",
      accent: "#fbbf24",
      font: "condensed",
      background: grad("#7c2d12", "#3b0764", 180),
      button: "minimal",
      style: { layout: "poster", textSize: "lg", nameCase: "upper", sections: "big" },
      effects: { name: "gradient" },
    },
  },
  {
    id: "brutal",
    name: "Brutal",
    for: ["art", "code"],
    theme: {
      mode: "light",
      accent: "#ff3e00",
      font: "grotesk",
      background: solid("#f2f0e9"),
      button: "fill",
      style: {
        buttonShape: "square",
        buttonShadow: "hard",
        radius: 0,
        cardOpacity: 100,
        blur: 0,
        surface: "frame",
        nameCase: "upper",
        nameSize: "xl",
        sections: "big",
        linkHover: "none",
      },
      effects: { avatarShape: "square", avatarFrame: "none" },
    },
  },
  {
    id: "candy",
    name: "Candy",
    for: ["personal", "streaming"],
    theme: {
      mode: "light",
      accent: "#db2777",
      font: "rounded",
      background: grad("#fce7f3", "#fef9c3", 135),
      button: "raised",
      style: { buttonShape: "pill", sections: "plain", linkHover: "none" },
      effects: { trail: "hearts", avatarFrame: "pulse" },
    },
  },
  {
    id: "arcade",
    name: "Arcade",
    for: ["streaming"],
    theme: {
      mode: "dark",
      accent: "#ff4fd8",
      font: "pixel",
      background: grad("#1a0b2e", "#05060a", 160),
      button: "raised",
      style: { radius: 4, nameSize: "lg", sections: "plain", linkHover: "none" },
    },
  },
  {
    id: "synthwave",
    name: "Synthwave",
    for: ["music", "streaming"],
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
    for: ["code"],
    theme: {
      mode: "dark",
      accent: "#4ade80",
      font: "mono",
      background: scene("grid"),
      button: "minimal",
      style: { layout: "index", align: "left", sections: "plain", radius: 2 },
      effects: { avatarFrame: "accent", avatarShape: "square" },
    },
  },
  {
    id: "matrix",
    name: "Matrix",
    for: ["code"],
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

/** The weight a font's headlines are set in. The single-weight fonts must not be faked bolder. */
export const HEAD_WEIGHT: Record<Theme["font"], number> = {
  geist: 650,
  serif: 400,
  mono: 600,
  grotesk: 750,
  rounded: 800,
  pixel: 600,
  tech: 650,
  elegant: 600,
  hand: 700,
  retro: 400,
  condensed: 700,
  wide: 750,
};

/**
 * Letter widths in ems, measured from each headline font, in the order of LETTER_KINDS. They size
 * a poster headline so its longest word fits.
 */
const LETTER_WIDTHS: Record<Theme["font"], [number, number, number, number, number, number]> = {
  geist: [0.31, 0.45, 0.9, 1, 0.65, 0.74],
  serif: [0.25, 0.34, 0.7, 0.67, 0.45, 0.55],
  mono: [0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
  grotesk: [0.29, 0.42, 0.95, 0.99, 0.65, 0.74],
  rounded: [0.31, 0.45, 0.89, 1.12, 0.61, 0.77],
  pixel: [0.35, 0.6, 0.78, 0.78, 0.62, 0.6],
  tech: [0.29, 0.47, 0.85, 1.01, 0.65, 0.68],
  elegant: [0.31, 0.47, 0.9, 0.95, 0.6, 0.75],
  hand: [0.25, 0.42, 0.57, 0.73, 0.46, 0.56],
  retro: [1, 1, 1, 1, 1, 1],
  condensed: [0.27, 0.39, 0.75, 0.95, 0.52, 0.6],
  wide: [0.33, 0.65, 1.22, 1.37, 0.87, 0.96],
};
/** The first that matches counts: narrow, slim, m and w, M and W, small letters, capitals. */
const LETTER_KINDS = [/[ijl.,'!|]/, /[frtIJ1-]/, /[mw]/, /[MW@]/, /[a-z0-9]/, /[A-Z]/];

export const headingFont = (theme: Theme) => theme.style.heading ?? theme.font;

/**
 * How many ems the longest word of a name takes, so CSS can divide the page's width by it. Names
 * are set as large as they fit in the poster and cover layouts.
 */
export function nameEms(name: string, theme: Theme) {
  const widths = LETTER_WIDTHS[headingFont(theme)];
  const { nameCase } = theme.style;
  const text =
    nameCase === "upper" ? name.toUpperCase() : nameCase === "lower" ? name.toLowerCase() : name;
  const width = (word: string) =>
    // Accents don't widen a letter; anything outside the Latin alphabet counts as a full em.
    Array.from(word.normalize("NFD").replace(/\p{M}/gu, "")).reduce(
      (sum, letter) => sum + (widths[LETTER_KINDS.findIndex((k) => k.test(letter))] ?? 1),
      0,
    );
  return Math.round(Math.max(2, ...text.split(/\s+/).map(width)) * 100) / 100;
}

/** Layouts where the name is the picture: always set in the heading font's own weight. */
/** The colours text can end up on, as far as they're known: scenes, images and videos aren't. */
function groundsOf({ background: b, button, accent }: Theme) {
  const page = b.type === "solid" || b.type === "pattern" ? [b.color] : [];
  if (b.type === "gradient") page.push(b.from, b.to);
  // Tinted buttons sit on the page with a little of the accent mixed in.
  return button === "solid" ? page.flatMap((c) => [c, mix(c, accent, 0.14)]) : page;
}

const POSTERS = new Set<Theme["style"]["layout"]>(["poster", "cover"]);

/**
 * Profile-scoped design tokens. Everything on a public page reads these variables, so a theme
 * is just a different set of values: no per-theme components or CSS.
 */
export function themeVars(theme: Theme): CSSProperties {
  const light = theme.mode === "light";
  const { style } = theme;
  const alpha = style.cardOpacity / 100;
  const heading = headingFont(theme);
  // With a text colour of your own, the quieter greys and the lines are made from it.
  const own = style.text;
  const tint = (n: number) => `color-mix(in oklab, ${own} ${n}%, transparent)`;
  const text = own ?? (light ? "#111418" : "#ebecee");
  const grounds = groundsOf(theme);
  const quiet = (tone: string, share: number) => {
    if (!own) return readableQuiet(tone, text, grounds);
    let n = share;
    while (n < 100 && grounds.some((g) => contrast(mix(g, own, n / 100), g) < 4.6)) n += 4;
    return tint(Math.min(n, 100));
  };
  const onAccent = readableOn(theme.accent);
  return {
    "--accent": theme.accent,
    "--on-accent": onAccent,
    // The second line on a filled button steps back only where it stays readable.
    "--p-dim": contrast(mix(theme.accent, onAccent, 0.85), theme.accent) >= 4.5 ? 0.85 : 1,
    "--p-text": text,
    "--p-inverse": readableOn(text),
    "--p-muted": quiet(light ? "#454d58" : "#b1b7c0", 84),
    "--p-faint": quiet(light ? "#535a64" : "#a0a7b1", 72),
    "--p-surface": light ? `rgb(255 255 255 / ${alpha + 0.17})` : `rgb(12 14 17 / ${alpha})`,
    "--p-item": own ? tint(8) : light ? "rgb(255 255 255 / 0.7)" : "rgb(255 255 255 / 0.045)",
    "--p-item-hover": own
      ? tint(14)
      : light
        ? "rgb(255 255 255 / 0.95)"
        : "rgb(255 255 255 / 0.08)",
    "--p-border": own ? tint(22) : light ? "rgb(17 20 24 / 0.1)" : "rgb(255 255 255 / 0.09)",
    "--p-font": FONT_VARS[theme.font],
    "--p-heading": FONT_VARS[heading],
    "--p-heading-weight": style.heading || POSTERS.has(style.layout) ? HEAD_WEIGHT[heading] : 600,
    "--p-name-size": {
      sm: "1.25rem",
      md: "1.5rem",
      lg: "clamp(1.75rem, 9cqw, 2.25rem)",
      xl: "clamp(2.25rem, 13cqw, 3.5rem)",
    }[style.nameSize],
    "--p-name-leading": { sm: 1.3, md: 1.3, lg: 1.12, xl: 1 }[style.nameSize],
    "--p-name-case": { none: "none", upper: "uppercase", lower: "lowercase" }[style.nameCase],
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

/** A preset applied on top of the defaults. Keeps what isn't a look: motion, banner, cursor, music, entry. */
export function applyPreset(
  id: string,
  t: PresetTheme,
  keep: Pick<Theme, "motion"> & Partial<Pick<Theme, "banner" | "cursor" | "music" | "enter">>,
): Theme {
  return themeSchema.parse({
    ...t,
    preset: id,
    motion: keep.motion,
    banner: keep.banner ?? null,
    cursor: keep.cursor ?? null,
    music: keep.music ?? null,
    enter: keep.enter ?? {},
  });
}

/** A CSS background that stands in for a theme's backdrop in small previews. */
export function swatchBackground(t: Pick<Theme, "mode" | "accent" | "background">) {
  const bg = t.background;
  if (bg.type === "solid") return bg.color;
  if (bg.type === "pattern") {
    const p = patternSwatch(bg);
    return `${p.backgroundImage} 0 0 / ${p.backgroundSize ?? "auto"}, ${bg.color}`;
  }
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  const base = t.mode === "light" ? "#f5f4f0" : "#07080a";
  return `radial-gradient(120% 80% at 30% 0%, color-mix(in oklab, ${t.accent} 35%, transparent), transparent 60%), ${base}`;
}

/** Every template as a complete theme, for previews. */
export const TEMPLATES = PRESETS.map((p) => ({
  ...p,
  full: applyPreset(p.id, p.theme, { motion: true }),
}));
