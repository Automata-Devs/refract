import { z } from "zod";

/*
 * Applications for the Verified and Verified organization badges and for staff positions.
 * Shared by the forms, the submit route and the admin review screen.
 */

export const APPLICATION_KINDS = ["verified", "verifiedorg", "staff"] as const;
export type ApplicationKind = (typeof APPLICATION_KINDS)[number];

export const STAFF_POSITIONS = {
  moderator: {
    label: "Moderator",
    about:
      "Handle reports: check pages, links and uploads against the rules, and hide or suspend what breaks them.",
    scenario:
      "A page is reported for impersonating a well-known streamer. It uses their name and photo, but its links go to the streamer's real channels. What do you check, and what do you decide?",
  },
  support: {
    label: "Support",
    about:
      "Answer questions and messages sent through the contact form, and point people to the right help.",
    scenario:
      "Someone writes in, upset that their account was suspended, and asks you to restore it straight away. How do you reply?",
  },
} as const;
export type StaffPosition = keyof typeof STAFF_POSITIONS;

/** Followers needed on one account to apply on reach alone. */
export const FOLLOWER_MINIMUM = 10_000;
/** After a rejection, how long before applying again for the same thing. */
export const REAPPLY_DAYS = 30;
/** Uploaded documents are deleted this long after the decision. */
export const FILE_KEEP_DAYS = 30;

export const VERIFIED_CATEGORIES = {
  creator: "Creator or influencer",
  developer: "Developer",
  artist: "Artist or designer",
  musician: "Musician or producer",
  streamer: "Streamer or gamer",
  public: "Public figure",
  journalist: "Journalist or writer",
  athlete: "Athlete",
  other: "Something else",
} as const;

export const ORG_TYPES = {
  company: "Company or business",
  brand: "Brand or product",
  nonprofit: "Non-profit or charity",
  community: "Community, team or group",
  media: "Media outlet",
  education: "School or university",
  government: "Government or public body",
  other: "Something else",
} as const;

const keys = <T extends Record<string, unknown>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `Write at least ${min} characters about ${what}` : `Add ${what}`)
    .max(max, `Keep ${what} under ${max} characters`);

const optionalText = (max: number) => z.string().trim().max(max).default("");

const httpUrl = z
  .string()
  .trim()
  .transform((s) => (/^https?:\/\//i.test(s) ? s : `https://${s}`))
  .pipe(z.url({ protocol: /^https?$/, message: "Enter a full link, like https://x.com/you" }))
  .pipe(z.string().max(300));

/** One to five links; blank rows from the form are dropped first. */
const links = (min: number) =>
  z
    .array(z.string())
    .default([])
    .transform((l) => l.map((s) => s.trim()).filter(Boolean))
    .pipe(
      z
        .array(httpUrl)
        .min(min, min === 1 ? "Add at least one link" : `Add at least ${min} links`)
        .max(5, "Five links at most"),
    );

const confirm = (message: string) => z.literal(true, { message });

export const verifiedSchema = z
  .object({
    profileId: z.string().min(1, "Choose a page"),
    category: z.enum(keys(VERIFIED_CATEGORIES)),
    basis: z.enum(["followers", "notable"]),
    accounts: links(1),
    followers: z.coerce.number().int().min(0).max(10_000_000_000).default(0),
    notability: optionalText(1500),
    press: links(0),
    linkInBio: confirm("Add your Refract link to one of those accounts' bios, then tick this"),
    notes: optionalText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.basis === "followers" && d.followers < FOLLOWER_MINIMUM)
      ctx.addIssue({
        code: "custom",
        path: ["followers"],
        message: `You need at least ${FOLLOWER_MINIMUM.toLocaleString("en")} followers on one account`,
      });
    if (d.basis === "notable" && d.notability.length < 40 && d.press.length === 0)
      ctx.addIssue({
        code: "custom",
        path: ["notability"],
        message: "Tell us what you're known for, or link to coverage of you",
      });
  });

export const orgSchema = z
  .object({
    profileId: z.string().min(1, "Choose a page"),
    orgName: text(2, 100, "the organization's name"),
    orgType: z.enum(keys(ORG_TYPES)),
    website: httpUrl,
    country: text(2, 60, "the country"),
    registration: optionalText(100),
    role: text(2, 80, "your role"),
    workEmail: z.union([z.literal(""), z.email("Enter a valid email address")]).default(""),
    basis: z.enum(["documents", "notable"]),
    notability: optionalText(1500),
    press: links(0),
    authority: confirm("Confirm you're allowed to represent this organization"),
    notes: optionalText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.basis === "notable" && d.notability.length < 40 && d.press.length === 0)
      ctx.addIssue({
        code: "custom",
        path: ["notability"],
        message:
          "Tell us how the organization is known, or link to proof (like its verified X account)",
      });
  });

export const staffSchema = z.object({
  position: z.enum(keys(STAFF_POSITIONS)),
  adult: confirm("You need to be 18 or older to join the team"),
  timezone: text(2, 60, "your time zone"),
  hours: z.coerce
    .number({ message: "Enter a number of hours" })
    .int()
    .min(1, "At least an hour a week")
    .max(40, "40 hours at most"),
  languages: text(2, 100, "the languages you speak"),
  discord: optionalText(40),
  experience: text(20, 2000, "your experience"),
  why: text(50, 2000, "why you want to join"),
  scenario: text(30, 2000, "the scenario"),
  confidential: confirm("Confirm you'll keep reports and messages confidential"),
});

export const SCHEMAS = { verified: verifiedSchema, verifiedorg: orgSchema, staff: staffSchema };
export type VerifiedAnswers = z.infer<typeof verifiedSchema>;
export type OrgAnswers = z.infer<typeof orgSchema>;
export type StaffAnswers = z.infer<typeof staffSchema>;

/** Organization documents: PDFs and images, up to three files of 5 MB. */
export const DOC_MAX_BYTES = 5 << 20;
export const DOC_MAX_FILES = 3;
export const DOC_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
} as const;
export type DocFormat = keyof typeof DOC_TYPES;
export const DOC_KEY = /^doc-[0-9a-f-]{36}\.(pdf|png|jpg|webp)$/;

/** Recognises a document by its first bytes, never by its name or the browser's word for it. */
export function sniffDoc(b: Uint8Array): DocFormat | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((x, j) => b[i + j] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf"; // %PDF-
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}

/** Where each form lives: /dashboard/apply/<slug>. */
export const APPLICATION_SLUGS: Record<ApplicationKind, string> = {
  verified: "verified",
  verifiedorg: "organization",
  staff: "staff",
};

export const APPLICATION_LABELS: Record<ApplicationKind, string> = {
  verified: "Verified",
  verifiedorg: "Verified organization",
  staff: "Join the team",
};

export const decisionSchema = z.object({
  id: z.string().min(1),
  approve: z.boolean(),
  decision: z.string().trim().max(2000).default(""),
});
