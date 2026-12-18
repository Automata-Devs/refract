/**
 * The visitor's cookie choice, kept in localStorage (no cookie of our own is needed to remember
 * it). Only one category is optional: embedded players, which load third-party content that may
 * set cookies. Everything else Refract stores is strictly necessary.
 */
export type Consent = { v: 1; embeds: boolean; at: number };

export const CONSENT_KEY = "refract-consent";
/** Ask again after a year, as the Dutch regulator advises. */
export const CONSENT_MAX_AGE = 365 * 24 * 60 * 60 * 1000;
/** Fired on window when the choice changes or the settings should open. */
export const CONSENT_EVENT = "refract:consent";
export const CONSENT_OPEN_EVENT = "refract:consent-open";

/** Parses a stored choice; anything malformed, from the future or older than a year counts as none. */
export function parseConsent(raw: string | null, now = Date.now()): Consent | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<Consent>;
    if (c.v !== 1 || typeof c.embeds !== "boolean" || typeof c.at !== "number") return null;
    if (c.at > now + 60_000 || now - c.at > CONSENT_MAX_AGE) return null;
    return { v: 1, embeds: c.embeds, at: c.at };
  } catch {
    return null;
  }
}

export function saveConsent(embeds: boolean) {
  const c: Consent = { v: 1, embeds, at: Date.now() };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(c));
  } catch {
    // Private mode or storage blocked: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function openConsentSettings() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
