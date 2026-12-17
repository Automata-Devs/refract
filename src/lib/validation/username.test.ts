import { describe, expect, it } from "vitest";
import { isReservedUsername, skeleton, usernameSchema } from "./username";

const valid = (v: string) => usernameSchema.safeParse(v).success;

describe("usernameSchema", () => {
  it("accepts normal handles and lowercases them", () => {
    expect(usernameSchema.parse("  Ada.Lovelace ")).toBe("ada.lovelace");
    expect(valid("pixel_wizard")).toBe(true);
    expect(valid("x99")).toBe(true);
  });

  it.each([
    ["ab", "too short"],
    ["a".repeat(25), "too long"],
    ["has space", "spaces"],
    ["émile", "non-ascii look-alikes"],
    [".lead", "leading separator"],
    ["trail_", "trailing separator"],
    ["dou..ble", "double separator"],
    ["a-b", "hyphen"],
  ])("rejects %s (%s)", (value) => {
    expect(valid(value)).toBe(false);
  });
});

describe("reserved usernames", () => {
  it.each([
    "admin",
    "dashboard",
    "api",
    "Login",
    "refract",
    "adm1n",
    "s.u.p.p.o.r.t",
    "refract_support",
    "official.refract",
    "refractstaff",
  ])("blocks %s", (value) => expect(isReservedUsername(value)).toBe(true));

  it.each(["adminton", "refraction_art", "teamrocket", "sam"])("allows %s", (value) => {
    expect(isReservedUsername(value)).toBe(false);
  });

  it("builds a skeleton that ignores separators and digit swaps", () => {
    expect(skeleton("R3.fr4ct_")).toBe("refract");
  });
});
