import "server-only";
import { env } from "@/lib/env";
import type { HumanAction } from "@/lib/human-check";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare's public "always passes" test key and the one token it hands out. */
const TEST_SITE_KEY = "1x00000000000000000000AA";
const TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

const appHost = () => new URL(env().NEXT_PUBLIC_APP_URL).hostname;

/** On a developer's machine and in tests, the test widget stands in for the real one. */
const isLocal = () => ["localhost", "127.0.0.1"].includes(appHost());

/** The public key the widget needs. Null when the live site isn't set up, which blocks sign-ups. */
export function humanCheckKey(): string | null {
  return isLocal() ? TEST_SITE_KEY : (env().TURNSTILE_SITE_KEY ?? null);
}

/**
 * Whether Cloudflare says a person solved the check on this form, on this site, just now. Tokens
 * work once. Anything unexpected counts as no: a missing key or an outage must not let bots in.
 */
export async function isHuman(token: unknown, action: HumanAction, ip?: string | null) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  if (isLocal()) return token === TEST_TOKEN;

  const secret = env().TURNSTILE_SECRET_KEY;
  if (!secret) {
    console.error("turnstile: TURNSTILE_SECRET_KEY is not set, so checked forms are blocked");
    return false;
  }
  try {
    const res = await fetch(VERIFY_URL, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
    });
    if (!res.ok) throw new Error(`siteverify answered ${res.status}`);
    const r = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
      "error-codes"?: string[];
    };
    if (r.success === true && r.action === action && r.hostname === appHost()) return true;
    console.warn("turnstile: refused", { action, errors: r["error-codes"] ?? [] });
    return false;
  } catch (e) {
    console.error("turnstile: could not check", e instanceof Error ? e.message : e);
    return false;
  }
}
