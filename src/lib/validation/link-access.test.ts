import { describe, expect, it } from "vitest";
import {
  limitReached,
  linkAccessSchema,
  publicLinkData,
  randomCode,
  readLinkAccess,
  SHORT_CODE,
  withoutSecrets,
  withUtm,
} from "./link-access";

const base = { lock: "none", maxClicks: null, code: "", utm: null } as const;

describe("link access", () => {
  it("reads stored controls and tolerates junk", () => {
    expect(readLinkAccess(null)).toEqual({
      lock: "none",
      maxClicks: null,
      clicks: 0,
      code: null,
      utm: null,
    });
    const a = readLinkAccess({
      lock: { type: "password", hash: "x", salt: "y" },
      maxClicks: 5,
      clicks: 5,
      code: "merch",
      utm: { source: "refract", medium: "bio", campaign: "" },
    });
    expect(a.lock).toBe("password");
    expect(limitReached(a)).toBe(true);
    expect(readLinkAccess({ lock: { type: "weird" }, maxClicks: "5", code: "NO SPACES" })).toEqual(
      expect.objectContaining({ lock: "none", maxClicks: null, code: null }),
    );
  });

  it("never exposes the hash or code publicly, or to the owner", () => {
    const data = { lock: { type: "password", hash: "h", salt: "s" }, code: "abc", foo: 1 };
    expect(publicLinkData(data)).toEqual({ lock: "password", icon: { kind: "auto" } });
    expect(publicLinkData({ ...data, icon: { kind: "emoji", value: "🎧" } }).icon).toEqual({
      kind: "emoji",
      value: "🎧",
    });
    expect(withoutSecrets(data)).toEqual({ lock: { type: "password" }, code: "abc", foo: 1 });
    expect(withoutSecrets({ foo: 1 })).toEqual({ foo: 1 });
  });

  it("validates input", () => {
    expect(linkAccessSchema.safeParse(base).success).toBe(true);
    expect(linkAccessSchema.safeParse({ ...base, lock: "password", password: "abc" }).success).toBe(
      false,
    );
    expect(linkAccessSchema.safeParse({ ...base, maxClicks: 0 }).success).toBe(false);
    expect(linkAccessSchema.safeParse({ ...base, maxClicks: Number.NaN }).success).toBe(false);
    expect(linkAccessSchema.parse({ ...base, code: " Merch-24 " }).code).toBe("merch-24");
    for (const code of ["ab", "-abc", "a b c", "x".repeat(33)]) {
      expect(linkAccessSchema.safeParse({ ...base, code }).success, code).toBe(false);
    }
    expect(
      linkAccessSchema.safeParse({ ...base, utm: { source: "a&b", medium: "", campaign: "" } })
        .success,
    ).toBe(false);
  });

  it("adds UTM tags without overriding the creator's own", () => {
    const utm = { source: "refract", medium: "link_in_bio", campaign: "" };
    expect(withUtm("https://shop.example/x?utm_source=mine", utm)).toBe(
      "https://shop.example/x?utm_source=mine&utm_medium=link_in_bio",
    );
    expect(withUtm("mailto:a@b.c", null)).toBe("mailto:a@b.c");
  });

  it("generates valid short codes", () => {
    for (let i = 0; i < 50; i++) expect(SHORT_CODE.test(randomCode())).toBe(true);
  });
});
