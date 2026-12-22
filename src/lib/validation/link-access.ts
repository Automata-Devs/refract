import { z } from "zod";
import { readLinkIcon } from "@/lib/link-icons";
import { readLinkLook } from "@/lib/link-look";

/*
 * Creator controls on a link, stored in the block's `data`:
 *   lock      { type: "password", hash, salt } | { type: "age" }
 *   maxClicks the link retires itself after this many clicks; `clicks` counts them
 *   code      short link: <site>/s/<code>, unique across everyone (see block_code_idx)
 *   utm       tags added to the destination when someone clicks
 * Secrets (the password hash) never leave the server: see `publicLinkData`.
 */

export const LOCKS = ["none", "password", "age"] as const;
export type LockType = (typeof LOCKS)[number];

export const SHORT_CODE = /^[a-z0-9][a-z0-9-]{2,31}$/;
const UTM_VALUE = /^[\w.+-]*$/;

const utmField = z
  .string()
  .trim()
  .max(60, "Keep tags under 60 characters")
  .regex(UTM_VALUE, "Use letters, numbers, dots, dashes and underscores");

export const linkAccessSchema = z
  .object({
    lock: z.enum(LOCKS),
    /** A new password; blank keeps the current one. */
    password: z.string().max(100).default(""),
    maxClicks: z.number().int().min(1, "At least 1 click").max(10_000_000).nullable(),
    resetClicks: z.boolean().default(false),
    code: z
      .string()
      .trim()
      .toLowerCase()
      .refine((s) => s === "" || SHORT_CODE.test(s), {
        message: "Use 3–32 letters, numbers or dashes, starting with a letter or number",
      })
      .default(""),
    utm: z.object({ source: utmField, medium: utmField, campaign: utmField }).nullable(),
  })
  .refine((a) => !(a.password && a.password.length < 4), {
    message: "Use at least 4 characters",
    path: ["password"],
  });

export type LinkAccessInput = z.input<typeof linkAccessSchema>;

export type LinkAccess = {
  lock: LockType;
  maxClicks: number | null;
  clicks: number;
  code: string | null;
  utm: { source: string; medium: string; campaign: string } | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Reads the controls from stored block data, tolerating anything malformed. */
export function readLinkAccess(data: unknown): LinkAccess {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const lock = d.lock as { type?: unknown } | undefined;
  const utm = d.utm as Record<string, unknown> | undefined;
  return {
    lock: lock?.type === "password" || lock?.type === "age" ? lock.type : "none",
    maxClicks: num(d.maxClicks),
    clicks: num(d.clicks) ?? 0,
    code: typeof d.code === "string" && SHORT_CODE.test(d.code) ? d.code : null,
    utm:
      utm && typeof utm === "object"
        ? {
            source: String(utm.source ?? ""),
            medium: String(utm.medium ?? ""),
            campaign: String(utm.campaign ?? ""),
          }
        : null,
  };
}

/** Whether a click limit has been used up. */
export const limitReached = (a: Pick<LinkAccess, "maxClicks" | "clicks">) =>
  a.maxClicks !== null && a.clicks >= a.maxClicks;

/** What a public page may know about a link's controls: never the hash or the code. */
export function publicLinkData(data: unknown) {
  const look = readLinkLook(data);
  return {
    lock: readLinkAccess(data).lock,
    icon: readLinkIcon(data),
    ...(look.image ? { image: look.image } : {}),
    ...(look.note ? { note: look.note } : {}),
    ...(look.size !== "auto" ? { size: look.size } : {}),
  };
}

/** Adds UTM tags to a destination, keeping any the creator already put in the URL. */
export function withUtm(url: string, utm: LinkAccess["utm"]) {
  if (!utm) return url;
  try {
    const u = new URL(url);
    for (const [k, v] of Object.entries(utm)) {
      if (v && !u.searchParams.has(`utm_${k}`)) u.searchParams.set(`utm_${k}`, v);
    }
    return u.toString();
  } catch {
    return url;
  }
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** A short, readable code without look-alike characters. */
export function randomCode(length = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Block data with the password hash and salt taken out, for the owner's own screens and export. */
export function withoutSecrets<T extends Record<string, unknown>>(data: T): T {
  if (!data || typeof data !== "object" || !("lock" in data)) return data;
  const { lock, ...rest } = data as { lock?: { type?: unknown } };
  return (lock && typeof lock === "object" ? { ...rest, lock: { type: lock.type } } : rest) as T;
}
