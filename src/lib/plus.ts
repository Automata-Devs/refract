import type { ProfileExtras } from "@/lib/validation/details";
import { defaultTheme, type Theme } from "@/lib/validation/theme";

/**
 * Which parts of a theme need Refract Prism. Everything else (presets, colours, layouts, scenes,
 * gradients, buttons, avatar shape and frame, the enter screen) is free.
 */

/** The four everyday fonts stay free; the display fonts are Refract Prism. */
export const FREE_FONTS = ["geist", "serif", "mono", "grotesk"] as const;
export const isPlusFont = (font: Theme["font"]) =>
  !(FREE_FONTS as readonly string[]).includes(font);

/** Effect values that are free: the "off" ones. */
const FREE_EFFECTS = {
  cursor: "default",
  trail: "none",
  name: "none",
  particles: "none",
} as const satisfies Partial<Record<keyof Theme["effects"], string>>;

export const isPlusEffect = <K extends keyof typeof FREE_EFFECTS>(
  key: K,
  value: Theme["effects"][K],
) => value !== FREE_EFFECTS[key];

/** Media uploads that are Refract Prism: background, banner and music (image blocks stay free). */
export const PLUS_MEDIA_KINDS = ["bg", "bn", "au"] as const;

/** Plain names of the Refract Prism features a theme uses, for notices. Empty when it's all free. */
export function plusFeaturesIn(theme: Theme): string[] {
  const out: string[] = [];
  if (isPlusFont(theme.font)) out.push("font");
  if (theme.style.heading && isPlusFont(theme.style.heading)) out.push("headline font");
  const fx = theme.effects;
  if (isPlusEffect("name", fx.name)) out.push("name effect");
  if (isPlusEffect("particles", fx.particles)) out.push("particles");
  if (isPlusEffect("cursor", fx.cursor)) out.push("cursor");
  if (isPlusEffect("trail", fx.trail)) out.push("cursor trail");
  if (fx.tilt) out.push("3D tilt");
  if (fx.spotlight) out.push("spotlight");
  if (theme.background.type === "media") out.push("uploaded background");
  if (theme.banner) out.push("banner");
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
  return {
    ...theme,
    font: isPlusFont(theme.font) ? defaultTheme.font : theme.font,
    background: theme.background.type === "media" ? defaultTheme.background : theme.background,
    banner: null,
    music: null,
    style:
      theme.style.heading && isPlusFont(theme.style.heading)
        ? { ...theme.style, heading: null }
        : theme.style,
    effects: {
      ...theme.effects,
      ...FREE_EFFECTS,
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
