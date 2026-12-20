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

type BadgeInfo = {
  label: string;
  /** What having it says about you. */
  about: string;
  /** How you get it. */
  unlock: string;
  /**
   * team: given automatically by the account's Refract role. granted: given by Refract staff and
   * stored in `profile.badges`. earned: worked out from the page itself (see lib/badges.ts).
   */
  kind: "team" | "granted" | "earned";
};

/** Every badge, in the order they show on a page. */
export const BADGES = {
  founder: {
    kind: "team",
    label: "Founder",
    about: "Started Refract.",
    unlock: "Belongs to the person who founded Refract.",
  },
  admin: {
    kind: "team",
    label: "Admin",
    about: "Runs Refract day to day: accounts, badges and the rules.",
    unlock: "Comes automatically with the admin role.",
  },
  moderator: {
    kind: "team",
    label: "Moderator",
    about: "Keeps Refract safe by handling reports.",
    unlock: "Comes automatically with the moderator role.",
  },
  support: {
    kind: "team",
    label: "Support",
    about: "Answers questions and messages sent to the Refract team.",
    unlock: "Comes automatically with the support role.",
  },
  developer: {
    kind: "granted",
    label: "Refract developer",
    about: "Builds Refract itself.",
    unlock: "Given by the Refract team to people actively working on Refract's code.",
  },
  tester: {
    kind: "granted",
    label: "Beta tester",
    about: "Tries new Refract features first and reports what breaks.",
    unlock: "Given by the Refract team to active testers.",
  },
  verified: {
    kind: "granted",
    label: "Verified",
    about: "Refract checked that this page belongs to who it says.",
    unlock:
      "Apply from Dashboard → Apply with 10,000+ followers somewhere, or if you are well known.",
  },
  verifiedorg: {
    kind: "granted",
    label: "Verified organization",
    about: "Refract checked that this page is the official page of a company, brand or group.",
    unlock:
      "Apply from Dashboard → Apply with legal documents, or if the organization is well known.",
  },
  partner: {
    kind: "granted",
    label: "Partner",
    about: "Works with Refract officially.",
    unlock: "Given to Refract's official partners.",
  },
  helper: {
    kind: "granted",
    label: "Helper",
    about: "Goes out of their way to help other people on Refract.",
    unlock: "Given by the Refract team for helping the community.",
  },
  translator: {
    kind: "granted",
    label: "Translator",
    about: "Helped translate Refract into another language.",
    unlock: "Given for contributing translations.",
  },
  bughunter: {
    kind: "granted",
    label: "Bug hunter",
    about: "Found a real bug or security issue in Refract.",
    unlock: "Report a bug or security issue that the team confirms.",
  },
  ambassador: {
    kind: "granted",
    label: "Ambassador",
    about: "Spreads the word about Refract.",
    unlock: "Given to members of Refract's ambassador programme.",
  },
  legend: {
    kind: "granted",
    label: "Legend",
    about: "Left a lasting mark on Refract.",
    unlock: "Given very rarely by the Refract team.",
  },
  early: {
    kind: "earned",
    label: "Early supporter",
    about: "Joined Refract during early access.",
    unlock: "Create an account while Refract is in early access.",
  },
  prism: {
    kind: "earned",
    label: "Refract Prism",
    about: "Has Refract Prism, the premium plan.",
    unlock: "Buy Refract Prism. It shows for as long as you have it.",
  },
  supporter: {
    kind: "granted",
    label: "Supporter",
    about: "Helps keep Refract going.",
    unlock: "Given by the Refract team to people who support the project.",
  },
  staffpick: {
    kind: "granted",
    label: "Staff pick",
    about: "A page the Refract team loves.",
    unlock: "Chosen by the Refract team.",
  },
  winner: {
    kind: "granted",
    label: "Contest winner",
    about: "Won first place in a Refract contest.",
    unlock: "Win a Refract contest.",
  },
  second: {
    kind: "granted",
    label: "Runner-up",
    about: "Came second in a Refract contest.",
    unlock: "Finish second in a Refract contest.",
  },
  third: {
    kind: "granted",
    label: "Third place",
    about: "Came third in a Refract contest.",
    unlock: "Finish third in a Refract contest.",
  },
  launch: {
    kind: "granted",
    label: "Launch week",
    about: "Was there the week Refract launched.",
    unlock: "Given to people who joined in Refract's launch week.",
  },
  winter2026: {
    kind: "granted",
    label: "Winter 2026",
    about: "Took part in the Winter 2026 event.",
    unlock: "Join in with the Winter 2026 event.",
  },
  views1k: {
    kind: "earned",
    label: "1K views",
    about: "This page has been viewed 1,000 times.",
    unlock: "Reach 1,000 views with Show view count turned on.",
  },
  views10k: {
    kind: "earned",
    label: "10K views",
    about: "This page has been viewed 10,000 times.",
    unlock: "Reach 10,000 views with Show view count turned on.",
  },
  views100k: {
    kind: "earned",
    label: "100K views",
    about: "This page has been viewed 100,000 times.",
    unlock: "Reach 100,000 views with Show view count turned on.",
  },
  views1m: {
    kind: "earned",
    label: "1M views",
    about: "This page has been viewed a million times.",
    unlock: "Reach 1,000,000 views with Show view count turned on.",
  },
  year1: {
    kind: "earned",
    label: "1 year on Refract",
    about: "Has been on Refract for a year.",
    unlock: "Keep your account for a year.",
  },
  year2: {
    kind: "earned",
    label: "2 years on Refract",
    about: "Has been on Refract for two years.",
    unlock: "Keep your account for two years.",
  },
  year3: {
    kind: "earned",
    label: "3+ years on Refract",
    about: "Has been on Refract for three years or more.",
    unlock: "Keep your account for three years.",
  },
} as const satisfies Record<string, BadgeInfo>;

export type Badge = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as Badge[];

type OfKind<K extends BadgeInfo["kind"]> = {
  [B in Badge]: (typeof BADGES)[B]["kind"] extends K ? B : never;
}[Badge];
export type TeamBadge = OfKind<"team">;
export type GrantedBadge = OfKind<"granted">;
export type EarnedBadge = OfKind<"earned">;

/** The badges staff can give from the admin console. Team and earned badges look after themselves. */
export const GRANTED_BADGE_IDS = BADGE_IDS.filter(
  (b): b is GrantedBadge => BADGES[b].kind === "granted",
);

/** Reads `profile.badges`: unknown ids and badges staff can't give are dropped. */
export const readBadges = (value: unknown): GrantedBadge[] =>
  Array.isArray(value) ? GRANTED_BADGE_IDS.filter((b) => value.includes(b)) : [];

/** What a shared link to the page shows as its picture. */
export const SHARE_IMAGES = ["card", "avatar", "banner"] as const;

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
  /** Show the account number ("UID #12") under the name. */
  showUid: z.boolean().catch(true).default(true),
  /** Show the Discord account linked in Settings on the page (and let /profile find it). */
  showDiscord: z.boolean().catch(false).default(false),
  /** Badges the owner has but took off, so they don't show. Everything else they have is on. */
  hiddenBadges: z
    .array(z.string())
    .catch([])
    .default([])
    .transform((list) => BADGE_IDS.filter((id) => list.includes(id))),
  /** Visitors see a content warning and confirm they're 18+ before the page shows. */
  sensitive: z.boolean().catch(false).default(false),
  /** Live Discord status and Spotify via Lanyard (lanyard.rest). */
  discordId: z
    .string()
    .catch("")
    .default("")
    .transform((s) => s.trim())
    .refine((s) => s === "" || DISCORD_ID.test(s), "A Discord user ID is 17 to 20 digits"),
  /** Ask search engines to leave the page out of their results (noindex, not in the sitemap). */
  hideFromSearch: z.boolean().catch(false).default(false),
  /** Refract Prism: the title and text shown when the page is shared. Empty uses the name and bio. */
  shareTitle: text(70),
  shareText: text(200),
  /** Refract Prism: the picture shown when the page is shared. "card" is the generated card. */
  shareImage: z.enum(SHARE_IMAGES).catch("card").default("card"),
  /** Leave the Refract badge and links off the page's footer (Refract Prism). */
  hideBranding: z.boolean().catch(false).default(false),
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
