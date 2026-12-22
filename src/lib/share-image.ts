import type { Theme } from "./validation/theme";

/** The social preview card ("og:image"), drawn in the owner's browser and stored as a JPEG. */
export const SHARE_IMAGE = { width: 1200, height: 630, maxBytes: 300 * 1024 } as const;

/** Bump when the card's design changes, so every card is redrawn on the owner's next visit. */
const DESIGN = 3;

export type ShareCardInput = {
  slug: string;
  displayName: string;
  bio: string;
  avatarKey: string | null;
  theme: Theme;
};

/** Fingerprint of everything the card shows. Also busts social caches via `?v=`. */
export function shareImageHash(p: ShareCardInput) {
  const { theme } = p;
  const text = JSON.stringify([
    DESIGN,
    p.slug,
    p.displayName,
    p.bio,
    p.avatarKey,
    theme.mode,
    theme.accent,
    theme.font,
    theme.background,
    theme.effects.avatarShape,
    theme.effects.avatarFrame,
    theme.style.heading,
    theme.style.nameCase,
    theme.style.text,
  ]);
  // FNV-1a, 32-bit, twice with different seeds: plenty for change detection.
  const fnv = (seed: number) => {
    let h = seed;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  };
  return fnv(0x811c9dc5) + fnv(0x2f6b1a3d);
}

export const SHARE_HASH = /^[0-9a-f]{16}$/;
