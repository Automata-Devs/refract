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
export const BUTTONS = ["glass", "solid", "outline", "minimal"] as const;

/** Card: one centred pane. Inline: a compact card with the avatar beside the name. Bento: the
 * profile beside a grid of link tiles. Split: profile and links side by side. Full: no card. */
export const LAYOUTS = ["card", "inline", "bento", "split", "full", "minimal"] as const;
export const SPACINGS = ["compact", "normal", "relaxed"] as const;
export const TEXT_SIZES = ["sm", "md", "lg"] as const;
export const ALIGNS = ["center", "left"] as const;
export const BUTTON_SHAPES = ["rounded", "pill", "square"] as const;
export const BUTTON_SHADOWS = ["none", "soft", "glow", "hard"] as const;
export const LINK_HOVERS = ["lift", "glow", "shine", "none"] as const;

export const CURSORS = ["default", "dot", "ring", "glow", "crosshair"] as const;
export const TRAILS = ["none", "sparkle", "comet", "bubbles", "hearts"] as const;
export const NAME_EFFECTS = ["none", "typewriter", "glitch", "gradient", "glow", "wave"] as const;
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
});

/** Decorative effects. All of them are skipped for visitors who prefer reduced motion. */
export const effectsSchema = z.object({
  cursor: z.enum(CURSORS).catch("default").default("default"),
  trail: z.enum(TRAILS).catch("none").default("none"),
  name: z.enum(NAME_EFFECTS).catch("none").default("none"),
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
