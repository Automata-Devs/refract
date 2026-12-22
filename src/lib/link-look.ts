import { z } from "zod";
import { MEDIA_KEY } from "./media";

/** How big a link is in the tile layouts. "auto" is a normal tile that stretches to fill a gap. */
export const TILE_SIZES = ["auto", "small", "wide", "tall", "large"] as const;
export type TileSize = (typeof TILE_SIZES)[number];

export const NOTE_MAX = 80;

/** A picture for the link, a line under its title and its tile size. Lives in the block's data. */
export const linkLookSchema = z.object({
  image: z
    .string()
    .regex(MEDIA_KEY)
    .refine((k) => k.startsWith("im-"), "Wrong kind of file")
    .nullable(),
  note: z.string().max(NOTE_MAX, `Keep it under ${NOTE_MAX} characters`),
  size: z.enum(TILE_SIZES),
});
export type LinkLook = z.infer<typeof linkLookSchema>;

export const PLAIN_LOOK: LinkLook = { image: null, note: "", size: "auto" };

/** The look stored with a link; anything missing or no longer valid falls back to plain. */
export function readLinkLook(data: unknown): LinkLook {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const pick = <K extends keyof LinkLook>(key: K): LinkLook[K] => {
    const parsed = linkLookSchema.shape[key].safeParse(d[key]);
    return parsed.success ? (parsed.data as LinkLook[K]) : PLAIN_LOOK[key];
  };
  // The marketing pages' made-up profiles use our own pictures; the schema never lets one be saved.
  if (typeof d.image === "string" && /^\/samples\/[a-z-]+\.webp$/.test(d.image)) {
    return { image: d.image, note: pick("note"), size: pick("size") };
  }
  return { image: pick("image"), note: pick("note"), size: pick("size") };
}
