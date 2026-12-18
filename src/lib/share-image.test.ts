import { describe, expect, it } from "vitest";
import { SHARE_HASH, shareImageHash } from "./share-image";
import { defaultTheme } from "./validation/theme";

const base = { slug: "mira", displayName: "Mira", bio: "Hi", avatarKey: null, theme: defaultTheme };

describe("share card hash", () => {
  it("is stable and well-formed", () => {
    expect(shareImageHash(base)).toBe(shareImageHash({ ...base }));
    expect(shareImageHash(base)).toMatch(SHARE_HASH);
  });

  it("changes with anything the card shows", () => {
    const h = shareImageHash(base);
    expect(shareImageHash({ ...base, displayName: "Mira V" })).not.toBe(h);
    expect(shareImageHash({ ...base, bio: "" })).not.toBe(h);
    expect(shareImageHash({ ...base, theme: { ...defaultTheme, accent: "#ff0000" } })).not.toBe(h);
  });

  it("ignores what the card doesn't show", () => {
    const h = shareImageHash(base);
    expect(shareImageHash({ ...base, theme: { ...defaultTheme, motion: false } })).toBe(h);
  });
});
