/*
 * Pure helpers for privacy-preserving analytics. Nothing here stores or returns an IP address
 * or a full user agent: only coarse buckets (device type, country, referring site).
 */

const BOT =
  /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|lighthouse|pagespeed|python|curl|wget|httpclient|go-http|node-fetch|axios|okhttp|scrapy|monitor|uptime/i;

/** Crawlers, link unfurlers and scripts. Headless browsers too, unless tests opt in. */
export function isBot(ua: string | null, allowHeadless = false) {
  if (!ua || ua.length < 20) return true;
  if (!allowHeadless && /headless/i.test(ua)) return true;
  return BOT.test(ua);
}

export type Device = "mobile" | "tablet" | "desktop";

export function deviceOf(ua: string): Device {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

/** Two-letter country from Cloudflare's header; unknown/Tor/anonymous values are dropped. */
export function countryOf(header: string | null) {
  const c = header?.toUpperCase();
  return c && /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
}

/**
 * The referring site's hostname only (never the path, which can carry personal data).
 * Visits from our own pages count as direct. `qr` marks scans of the profile's QR code.
 */
export function referrerHostOf(referrer: unknown, ownHost: string) {
  if (referrer === "qr") return "qr";
  if (typeof referrer !== "string" || !referrer || referrer.length > 2048) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/^m\./, "");
    if (!host || host === ownHost.replace(/^www\./, "") || host.length > 100) return null;
    return host;
  } catch {
    return null;
  }
}

export async function visitorHash(parts: string[]) {
  const data = new TextEncoder().encode(parts.join("\u0000"));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const RANGES = [7, 30, 90, 365] as const;
export type Range = (typeof RANGES)[number];
