import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isReservedUsername, skeleton, usernameSchema } from "./username";

const valid = (v: string) => usernameSchema.safeParse(v).success;

describe("usernameSchema", () => {
  it("accepts normal handles and lowercases them", () => {
    expect(usernameSchema.parse("  Ada.Lovelace ")).toBe("ada.lovelace");
    expect(valid("pixel_wizard")).toBe(true);
    expect(valid("x99")).toBe(true);
  });

  it("allows 1 to 50 characters (plans pick the real limit)", () => {
    expect(valid("q")).toBe(true);
    expect(valid("ab")).toBe(true);
    expect(valid("a".repeat(50))).toBe(true);
    expect(valid("a".repeat(51))).toBe(false);
    expect(valid("")).toBe(false);
  });

  it("can't take a site route or a top-level file, or that page could never be reached", () => {
    const routes = ["src/app", "src/app/(auth)", "src/app/(legal)"].flatMap((d) =>
      readdirSync(d, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !/^[[(]/.test(e.name))
        .map((e) => e.name),
    );
    const taken = [...routes, ...readdirSync("public")];
    expect(taken.filter(valid)).toEqual([]);
  });

  it.each([
    ["a".repeat(51), "too long"],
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
