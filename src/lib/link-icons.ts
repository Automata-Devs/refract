import { z } from "zod";

/**
 * Symbols a creator can put on a link. Names are our own keys, mapped to icons in
 * components/profile/link-symbol.tsx, so the stored value survives an icon-set update.
 */
export const LINK_SYMBOLS = [
  "link",
  "globe",
  "mail",
  "phone",
  "chat",
  "calendar",
  "pin",
  "bag",
  "store",
  "gift",
  "ticket",
  "coins",
  "heart",
  "star",
  "sparkles",
  "bolt",
  "flame",
  "trophy",
  "music",
  "headphones",
  "mic",
  "podcast",
  "radio",
  "video",
  "camera",
  "image",
  "gamepad",
  "code",
  "terminal",
  "book",
  "pen",
  "palette",
  "news",
  "briefcase",
  "school",
  "rocket",
  "coffee",
  "shirt",
  "download",
  "file",
  "users",
  "ghost",
] as const;
export type LinkSymbol = (typeof LINK_SYMBOLS)[number];

/** One emoji, with skin tones, flags and joined sequences allowed; nothing else. */
const EMOJI =
  /^(?:\p{Regional_Indicator}{2}|[#*0-9]\ufe0f?\u20e3|\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})*(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})*)*)$/u;

export const isEmoji = (s: string) => s.length <= 16 && EMOJI.test(s);

/**
 * What sits in front of a link's title. `auto` picks the platform's own logo when the address
 * is a known one and a generic globe otherwise; nothing is fetched from the linked site.
 */
export const linkIconSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("auto") }),
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("symbol"), name: z.enum(LINK_SYMBOLS) }),
  z.object({
    kind: z.literal("emoji"),
    value: z.string().trim().refine(isEmoji, "Use a single emoji"),
  }),
]);
export type LinkIcon = z.infer<typeof linkIconSchema>;

export const AUTO_ICON: LinkIcon = { kind: "auto" };

/** The icon stored in a block's data, or `auto` when there is none or it no longer parses. */
export function readLinkIcon(data: unknown): LinkIcon {
  const raw = data && typeof data === "object" ? (data as { icon?: unknown }).icon : undefined;
  const parsed = linkIconSchema.safeParse(raw);
  return parsed.success ? parsed.data : AUTO_ICON;
}
