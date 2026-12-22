import { checkText } from "@/lib/automod/text";
import { z } from "zod";

import { USERNAME_MAX, USERNAME_MIN } from "./username-length";

export { USERNAME_MAX, USERNAME_MIN };

/** Top-level routes and words that would let someone pose as the platform. */
const RESERVED = new Set([
  // the AI moderator's account (server/ai-judge.ts)
  "refract_ai",
  "refractai",
  "refract_bot",
  // routes
  "s",
  "go",
  "media",
  "onboarding",
  // files served at the top level (usernames may contain dots)
  "og.jpg",
  "email",
  "favicon.ico",
  "icon.svg",
  "robots.txt",
  "sitemap.xml",
  "manifest.json",
  "manifest.webmanifest",
  "about",
  "account",
  "admin",
  "api",
  "app",
  "auth",
  "blog",
  "dashboard",
  "design",
  "discover",
  "docs",
  "download",
  "edit",
  "explore",
  "help",
  "home",
  "legal",
  "login",
  "logout",
  "new",
  "pricing",
  "privacy",
  "profile",
  "register",
  "report",
  "reset",
  "settings",
  "signin",
  "signout",
  "signup",
  "sitemap",
  "static",
  "status",
  "support",
  "terms",
  "verify",
  "www",
  "cookies",
  "contact",
  "abuse",
  "security",
  "dmca",
  "copyright",
  "guidelines",
  "robots",
  "favicon",
  "_next",
  "badges",
  "samples",
  "beta",
  "feedback",
  "invite",
  "waitlist",
  "moderation",
  "rules",
  "appeal",
  "appeals",
  "discord",
  // impersonation
  "refract",
  "official",
  "staff",
  "team",
  "moderator",
  "mod",
  "mods",
  "root",
  "system",
  "owner",
  "administrator",
  "null",
  "undefined",
  "anonymous",
  "everyone",
  "here",
]);

/** Fragments that, combined with the brand, read as official accounts. */
const SENSITIVE = ["admin", "staff", "support", "official", "moderator", "security", "team"];

const LEET: Record<string, string> = { "0": "o", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" };

/**
 * Collapses separators and digit look-alikes so `adm1n` and `a.d.m.i.n` match `admin`.
 * `1` stands in for both `i` and `l`, so it is passed explicitly.
 */
export function skeleton(username: string, one: "i" | "l" = "l"): string {
  return username
    .toLowerCase()
    .replace(/[._-]/g, "")
    .replace(/[0-9]/g, (d) => (d === "1" ? one : (LEET[d] ?? d)));
}

export function isReservedUsername(username: string): boolean {
  const lower = username.toLowerCase();
  return [lower, skeleton(lower, "i"), skeleton(lower, "l")].some(
    (s) => RESERVED.has(s) || (s.includes("refract") && SENSITIVE.some((w) => s.includes(w))),
  );
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, "Choose a username")
  .max(USERNAME_MAX, `Use at most ${USERNAME_MAX} characters`)
  .regex(/^[a-z0-9._]+$/, "Use only letters, numbers, dots and underscores")
  .regex(/^[a-z0-9]/, "Start with a letter or number")
  .regex(/[a-z0-9]$/, "End with a letter or number")
  .refine((v) => !/[._]{2}/.test(v), "Don't use two separators in a row")
  .refine((v) => !isReservedUsername(v), "This username is not available")
  .refine(
    (v) =>
      !checkText(v.replace(/[._]/g, " "), { field: "username" }).some(
        (h) => h.severity === "block",
      ),
    "This username isn't allowed. See our community rules.",
  );
