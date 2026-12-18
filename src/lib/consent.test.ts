import { describe, expect, it } from "vitest";
import { CONSENT_MAX_AGE, parseConsent } from "./consent";

const now = Date.UTC(2026, 11, 18);
const raw = (c: unknown) => JSON.stringify(c);

describe("parseConsent", () => {
  it("reads a stored choice", () => {
    expect(parseConsent(raw({ v: 1, embeds: true, at: now - 1000 }), now)).toEqual({
      v: 1,
      embeds: true,
      at: now - 1000,
    });
    expect(parseConsent(raw({ v: 1, embeds: false, at: now }), now)?.embeds).toBe(false);
  });

  it("treats missing, malformed or unknown versions as no choice", () => {
    expect(parseConsent(null, now)).toBeNull();
    expect(parseConsent("{", now)).toBeNull();
    expect(parseConsent(raw({ v: 2, embeds: true, at: now }), now)).toBeNull();
    expect(parseConsent(raw({ v: 1, embeds: "yes", at: now }), now)).toBeNull();
  });

  it("asks again after a year, and ignores dates in the future", () => {
    expect(
      parseConsent(raw({ v: 1, embeds: true, at: now - CONSENT_MAX_AGE - 1 }), now),
    ).toBeNull();
    expect(parseConsent(raw({ v: 1, embeds: true, at: now + 3_600_000 }), now)).toBeNull();
  });
});
