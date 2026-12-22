import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  NEXT_PUBLIC_APP_URL: z.url(),
  DISCORD_CLIENT_ID: optional,
  DISCORD_CLIENT_SECRET: optional,
  /** The Discord app's public key, for checking slash-command requests (see lib/discord.ts). */
  DISCORD_PUBLIC_KEY: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  RESEND_API_KEY: optional,
  /** Interim mail carrier for auth emails until Refract has a domain (see server/firebase-mailer.ts). */
  FIREBASE_API_KEY: optional,
  EMAIL_FROM: z.string().default("Refract <hello@localhost>"),
  /** Cloudflare Turnstile, the bot check on sign-up. The site key is public (see server/turnstile.ts). */
  TURNSTILE_SITE_KEY: optional,
  TURNSTILE_SECRET_KEY: optional,
  SAFE_BROWSING_API_KEY: optional,
  /** Enables Last.fm "now playing" on profiles (free key from last.fm/api). */
  LASTFM_API_KEY: optional,
  /** Refract Prism through Polar (see server/billing.ts). Billing stays off until all four are set. */
  POLAR_ACCESS_TOKEN: optional,
  POLAR_WEBHOOK_SECRET: optional,
  /** The one-time Refract Prism product. */
  POLAR_PRODUCT: optional,
  POLAR_PRODUCT_MONTHLY: optional,
  POLAR_PRODUCT_YEARLY: optional,
  /** "sandbox" to test with Polar's sandbox (sandbox.polar.sh); production otherwise. */
  POLAR_SERVER: z.enum(["production", "sandbox"]).default("production"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated server env. Parsed lazily because Workers populate process.env per request. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
