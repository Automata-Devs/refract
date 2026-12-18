import { z } from "zod";

const clean = (s: string) =>
  s.replace(/[\u0000-\u001f\u007f\u200b-\u200c\u200e-\u200f\u202a-\u202e\u2066-\u2069]/g, "");

const text = (max: number) =>
  z
    .string()
    .catch("")
    .default("")
    .transform(clean)
    .pipe(z.string().trim().max(max, `Keep it under ${max} characters`));

/** One emoji (any sequence that renders as a single symbol), or nothing. */
const emoji = z
  .string()
  .catch("")
  .default("")
  .transform((s) => s.trim())
  .refine(
    (s) =>
      s === "" ||
      ([...new Intl.Segmenter().segment(s)].length === 1 && /\p{Extended_Pictographic}/u.test(s)),
    "Pick a single emoji",
  );

const DISCORD_ID = /^\d{17,20}$/;
const LASTFM_USER = /^[A-Za-z][\w-]{1,14}$/;

/**
 * Owner-editable extras shown on the profile. Stored in `profile.details`; every field tolerates
 * missing or broken stored values so older rows always parse.
 */
export const profileExtrasSchema = z.object({
  pronouns: text(24),
  location: text(40),
  status: z.object({ emoji, text: text(80) }).prefault({}),
  showViews: z.boolean().catch(false).default(false),
  /** Visitors see a content warning and confirm they're 18+ before the page shows. */
  sensitive: z.boolean().catch(false).default(false),
  /** Live Discord status and Spotify via Lanyard (lanyard.rest). */
  discordId: z
    .string()
    .catch("")
    .default("")
    .transform((s) => s.trim())
    .refine((s) => s === "" || DISCORD_ID.test(s), "A Discord user ID is 17 to 20 digits"),
  /** "Now playing" from Last.fm. */
  lastfm: z
    .string()
    .catch("")
    .default("")
    .transform((s) => s.trim())
    .refine((s) => s === "" || LASTFM_USER.test(s), "That isn't a valid Last.fm username"),
});
export type ProfileExtras = z.infer<typeof profileExtrasSchema>;

/** Reads stored details, dropping anything invalid instead of failing. */
export function readExtras(value: unknown): ProfileExtras {
  const parsed = profileExtrasSchema.safeParse(value ?? {});
  if (parsed.success) return parsed.data;
  // A field that fails a refine (rather than a catch) is dropped field by field.
  const raw = (value ?? {}) as Record<string, unknown>;
  const out = profileExtrasSchema.parse({});
  for (const key of Object.keys(out) as (keyof ProfileExtras)[]) {
    const one = profileExtrasSchema.shape[key].safeParse(raw[key]);
    if (one.success) (out as Record<string, unknown>)[key] = one.data;
  }
  return out;
}

export const BADGES = {
  founder: { label: "Founder", color: "#ffc83d" },
  staff: { label: "Refract staff", color: "#d4ff4f" },
  verified: { label: "Verified", color: "#4fa3ff" },
  early: { label: "Early supporter", color: "#ffb84f" },
  partner: { label: "Partner", color: "#c084fc" },
} as const;
export type Badge = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as Badge[];

export const readBadges = (value: unknown): Badge[] =>
  Array.isArray(value) ? BADGE_IDS.filter((b) => value.includes(b)) : [];
