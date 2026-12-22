import { z } from "zod";
import { MEDIA_KEY } from "@/lib/media";

export const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex colour like #d4ff4f");

export const FONTS = [
  "geist",
  "serif",
  "mono",
  "grotesk",
  "rounded",
  "pixel",
  "tech",
  "elegant",
  "hand",
  "retro",
  "condensed",
  "wide",
] as const;
export const SCENES = ["aurora", "nebula", "grid", "dusk", "none"] as const;
/** Repeating patterns, drawn in two colours by CSS (lib/pattern.ts). */
export const PATTERNS = [
  "dots",
  "halftone",
  "stripes",
  "checker",
  "rays",
  "rings",
  "paper",
  "zigzag",
] as const;
/** Glass, a tint of the accent, an outline and a plain rule; then filled with the accent, filled
 * with the text colour, and a key that presses down. "solid" is the tint: the name is stored. */
export const BUTTONS = ["glass", "solid", "outline", "minimal", "fill", "ink", "raised"] as const;

/** Card: one centred pane. Inline: a compact card with the avatar beside the name. Bento: the
 * profile beside a grid of link tiles. Split: profile and links side by side. Full: no card.
 * Poster: a huge name over large ruled links. Cover: the photo fills the top. Index: a table. */
export const LAYOUTS = [
  "card",
  "inline",
  "bento",
  "split",
  "full",
  "minimal",
  "poster",
  "cover",
  "index",
] as const;
/** What the card is made of: frosted glass, a plain sheet, or a thick frame with a hard shadow. */
export const SURFACES = ["glass", "flat", "frame"] as const;
export const NAME_SIZES = ["sm", "md", "lg", "xl"] as const;
export const NAME_CASES = ["none", "upper", "lower"] as const;
/** How section titles look. "label" is the small spaced-out capitals pages started with. */
export const SECTION_STYLES = ["label", "plain", "rule", "big"] as const;
/** How the page arrives. All of them are skipped for visitors who prefer reduced motion. */
export const ENTRANCES = ["rise", "cascade", "focus", "slide", "none"] as const;
export const SPACINGS = ["compact", "normal", "relaxed"] as const;
export const TEXT_SIZES = ["sm", "md", "lg"] as const;
export const ALIGNS = ["center", "left"] as const;
export const BUTTON_SHAPES = ["rounded", "pill", "square"] as const;
export const BUTTON_SHADOWS = ["none", "soft", "glow", "hard"] as const;
export const LINK_HOVERS = ["lift", "glow", "shine", "none"] as const;

export const CURSORS = ["default", "dot", "ring", "glow", "crosshair"] as const;
export const TRAILS = ["none", "sparkle", "comet", "bubbles", "hearts"] as const;
export const NAME_EFFECTS = ["none", "typewriter", "glitch", "gradient", "glow", "wave"] as const;
/** How the bio shows: all at once, or typed out a line at a time. */
export const BIO_EFFECTS = ["none", "typewriter"] as const;
export const PARTICLES = [
  "none",
  "snow",
  "rain",
  "stars",
  "sparkles",
  "fireflies",
  "bubbles",
  "petals",
] as const;
export const AVATAR_FRAMES = ["gradient", "none", "accent", "glow", "pulse", "dashed"] as const;
export const AVATAR_SHAPES = ["circle", "rounded", "square", "hexagon"] as const;

const mediaKey = (kind: string) =>
  z
    .string()
    .regex(MEDIA_KEY)
    .refine((k) => k.startsWith(`${kind}-`), "Wrong kind of file");

const int = (min: number, max: number, fallback: number) =>
  z.number().int().min(min).max(max).catch(fallback).default(fallback);

/** Layout and spacing. Every field has a default, so older stored themes keep working. */
export const styleSchema = z.object({
  layout: z.enum(LAYOUTS).catch("card").default("card"),
  align: z.enum(ALIGNS).catch("center").default("center"),
  spacing: z.enum(SPACINGS).catch("normal").default("normal"),
  textSize: z.enum(TEXT_SIZES).catch("md").default("md"),
  radius: int(0, 32, 14),
  cardOpacity: int(0, 100, 55),
  blur: int(0, 40, 24),
  buttonShape: z.enum(BUTTON_SHAPES).catch("rounded").default("rounded"),
  buttonShadow: z.enum(BUTTON_SHADOWS).catch("none").default("none"),
  linkHover: z.enum(LINK_HOVERS).catch("lift").default("lift"),
  showUsername: z.boolean().catch(true).default(true),
  surface: z.enum(SURFACES).catch("glass").default("glass"),
  /** A second font for the name and big section titles; null uses the page's font. */
  heading: z.enum(FONTS).nullable().catch(null).default(null),
  nameSize: z.enum(NAME_SIZES).catch("md").default("md"),
  nameCase: z.enum(NAME_CASES).catch("none").default("none"),
  sections: z.enum(SECTION_STYLES).catch("label").default("label"),
  /** The text colour; null uses the mode's own, which always reads well. */
  text: hexColor.nullable().catch(null).default(null),
  entrance: z.enum(ENTRANCES).catch("rise").default("rise"),
});

/** Decorative effects. All of them are skipped for visitors who prefer reduced motion. */
export const effectsSchema = z.object({
  cursor: z.enum(CURSORS).catch("default").default("default"),
  trail: z.enum(TRAILS).catch("none").default("none"),
  name: z.enum(NAME_EFFECTS).catch("none").default("none"),
  bio: z.enum(BIO_EFFECTS).catch("none").default("none"),
  particles: z.enum(PARTICLES).catch("none").default("none"),
  avatarFrame: z.enum(AVATAR_FRAMES).catch("gradient").default("gradient"),
  avatarShape: z.enum(AVATAR_SHAPES).catch("circle").default("circle"),
  tilt: z.boolean().catch(false).default(false),
  spotlight: z.boolean().catch(false).default(false),
});

export const themeSchema = z.object({
  preset: z.string().max(32).default("graphite"),
  mode: z.enum(["dark", "light"]).default("dark"),
  accent: hexColor.default("#d4ff4f"),
  font: z.enum(FONTS).default("geist"),
  background: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("scene"), scene: z.enum(SCENES) }),
      z.object({ type: z.literal("solid"), color: hexColor }),
      z.object({
        type: z.literal("gradient"),
        from: hexColor,
        to: hexColor,
        angle: z.number().int().min(0).max(360),
      }),
      /** Two colours: `color` behind, `ink` for the shapes; `scale` is their size in pixels. */
      z.object({
        type: z.literal("pattern"),
        pattern: z.enum(PATTERNS),
        color: hexColor,
        ink: hexColor,
        scale: int(8, 96, 28),
      }),
      /** An uploaded image, GIF or video, darkened (`dim`, %) and optionally blurred (px). */
      z.object({
        type: z.literal("media"),
        key: mediaKey("bg"),
        dim: int(0, 90, 35),
        blur: int(0, 24, 0),
      }),
    ])
    .default({ type: "scene", scene: "aurora" }),
  button: z.enum(BUTTONS).default("glass"),
  motion: z.boolean().default(true),
  style: styleSchema.prefault({}),
  effects: effectsSchema.prefault({}),
  banner: z
    .object({ key: mediaKey("bn") })
    .nullable()
    .catch(null)
    .default(null),
  /** An uploaded picture used as the mouse pointer. Replaces `effects.cursor` while it's set. */
  cursor: z
    .object({ key: mediaKey("cu") })
    .nullable()
    .catch(null)
    .default(null),
  /**
   * A full-screen "enter" screen over the page. Visitors tap it to come in, which also counts as
   * the gesture browsers need before music may play.
   */
  enter: z
    .object({
      enabled: z.boolean().catch(false).default(false),
      text: z.string().trim().max(40).catch("").default(""),
      /** Start the background music when the visitor enters. */
      music: z.boolean().catch(true).default(true),
    })
    .catch({ enabled: false, text: "", music: true })
    .prefault({}),
  /** Background music. Never autoplays: visitors start it themselves, or by entering. */
  music: z
    .object({ key: mediaKey("au"), title: z.string().trim().max(80).default("") })
    .nullable()
    .catch(null)
    .default(null),
});

export type Theme = z.infer<typeof themeSchema>;
export const defaultTheme: Theme = themeSchema.parse({});

/** Older or partial stored themes are normalised instead of breaking the page. */
export function readTheme(value: unknown): Theme {
  const parsed = themeSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : defaultTheme;
}
