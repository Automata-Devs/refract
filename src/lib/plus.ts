import { isMoving, mediaKind } from "@/lib/media";
import type { ProfileExtras } from "@/lib/validation/details";
import { defaultTheme, type Theme } from "@/lib/validation/theme";

/**
 * Which parts of a theme need Refract Prism. A free page should look finished, so colours, layouts,
 * templates, a banner, a background picture and a few of each effect are free. Prism is the show:
 * everything that moves or plays, every effect and font, and the owner's own cursor.
 */

export const FREE_FONTS = ["geist", "serif", "mono", "grotesk", "rounded", "condensed"] as const;
export const isPlusFont = (font: Theme["font"]) =>
  !(FREE_FONTS as readonly string[]).includes(font);

/** The effects a free page can use. The first of each is "off". */
export const FREE_EFFECTS = {
  cursor: ["default", "dot", "crosshair"],
  trail: ["none"],
  name: ["none", "glow", "gradient"],
  bio: ["none"],
  particles: ["none", "snow", "stars"],
} as const satisfies { [K in keyof Theme["effects"]]?: readonly Theme["effects"][K][] };

export type TieredEffect = keyof typeof FREE_EFFECTS;
export const isPlusEffect = <K extends TieredEffect>(key: K, value: Theme["effects"][K]) =>
  !(FREE_EFFECTS[key] as readonly string[]).includes(value);

/** Uploads that are Refract Prism whatever the file. Backgrounds only are when they move. */
export const PLUS_MEDIA_KINDS = ["au", "cu"] as const;
export const isPlusMedia = (key: string) =>
  (PLUS_MEDIA_KINDS as readonly string[]).includes(mediaKind(key)) ||
  (mediaKind(key) === "bg" && isMoving(key));

const movingBackground = (t: Theme) =>
  t.background.type === "media" && isPlusMedia(t.background.key);

/** Plain names of the Refract Prism features a theme uses, for notices. Empty when it's all free. */
export function plusFeaturesIn(theme: Theme): string[] {
  const out: string[] = [];
  if (isPlusFont(theme.font)) out.push("font");
  if (theme.style.heading && isPlusFont(theme.style.heading)) out.push("headline font");
  const fx = theme.effects;
  if (isPlusEffect("name", fx.name)) out.push("name effect");
  if (isPlusEffect("bio", fx.bio)) out.push("typed bio");
  if (isPlusEffect("particles", fx.particles)) out.push("particles");
  if (isPlusEffect("cursor", fx.cursor) || theme.cursor) out.push("cursor");
  if (isPlusEffect("trail", fx.trail)) out.push("cursor trail");
  if (fx.tilt) out.push("3D tilt");
  if (fx.spotlight) out.push("spotlight");
  if (movingBackground(theme)) out.push("moving background");
  if (theme.music) out.push("music");
  return out;
}

/**
 * The theme with every Refract Prism part switched to its free default. Used to show a free
 * account's page (the stored theme is kept, so it all comes back with Refract Prism) and when a free
 * account saves.
 */
export function withoutPlus(theme: Theme): Theme {
  if (!plusFeaturesIn(theme).length) return theme;
  const fx = theme.effects;
  return {
    ...theme,
    font: isPlusFont(theme.font) ? defaultTheme.font : theme.font,
    background: movingBackground(theme) ? defaultTheme.background : theme.background,
    cursor: null,
    music: null,
    style:
      theme.style.heading && isPlusFont(theme.style.heading)
        ? { ...theme.style, heading: null }
        : theme.style,
    effects: {
      ...fx,
      cursor: isPlusEffect("cursor", fx.cursor) ? "default" : fx.cursor,
      trail: isPlusEffect("trail", fx.trail) ? "none" : fx.trail,
      name: isPlusEffect("name", fx.name) ? "none" : fx.name,
      bio: isPlusEffect("bio", fx.bio) ? "none" : fx.bio,
      particles: isPlusEffect("particles", fx.particles) ? "none" : fx.particles,
      tilt: false,
      spotlight: false,
    },
  };
}

/** "font, particles and music" */
export function listFeatures(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** The page extras with the Refract Prism ones (badge hiding, share preview) set back to free. */
export const withoutPlusExtras = <T extends Pick<ProfileExtras, PlusExtra>>(extras: T): T => ({
  ...extras,
  hideBranding: false,
  shareTitle: "",
  shareText: "",
  shareImage: "card",
});
type PlusExtra = "hideBranding" | "shareTitle" | "shareText" | "shareImage";
