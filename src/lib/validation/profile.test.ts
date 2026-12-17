import { describe, expect, it } from "vitest";
import { linkSettingsSchema } from "./profile";
import { readTheme, themeSchema } from "./theme";

describe("linkSettingsSchema", () => {
  it("requires the end to be after the start", () => {
    const base = { featured: false, startsAt: "2027-01-02T00:00:00.000Z" };
    expect(
      linkSettingsSchema.safeParse({ ...base, endsAt: "2027-01-01T00:00:00.000Z" }).success,
    ).toBe(false);
    expect(
      linkSettingsSchema.safeParse({ ...base, endsAt: "2027-01-03T00:00:00.000Z" }).success,
    ).toBe(true);
    expect(linkSettingsSchema.safeParse({ ...base, endsAt: null }).success).toBe(true);
    expect(linkSettingsSchema.safeParse({ ...base, endsAt: "tomorrow" }).success).toBe(false);
  });
});

describe("themes", () => {
  it("falls back to defaults for old or tampered themes", () => {
    expect(readTheme({ accent: "#ff0000" })).toMatchObject({ accent: "#ff0000", mode: "dark" });
    expect(readTheme({ accent: "red;background:url(x)" }).accent).toBe("#d4ff4f");
    expect(readTheme(null).font).toBe("geist");
  });

  it("only accepts known values", () => {
    expect(themeSchema.safeParse({ font: "comic" }).success).toBe(false);
    expect(
      themeSchema.safeParse({ background: { type: "solid", color: "url(javascript:1)" } }).success,
    ).toBe(false);
  });
});
