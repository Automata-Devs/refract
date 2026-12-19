import { describe, expect, it } from "vitest";
import { earlyAccess } from "@/config/early-access";
import { roleBadges } from "@/lib/roles";
import { earnedBadges, fullYears, ownedBadges, shownBadges } from "./badges";
import { BADGES, GRANTED_BADGE_IDS, profileExtrasSchema, readExtras } from "./validation/details";

const now = new Date("2026-12-18T12:00:00Z");

describe("badges", () => {
  it("counts whole years like a birthday", () => {
    expect(fullYears(new Date("2025-12-18T00:00:00Z"), now)).toBe(1);
    expect(fullYears(new Date("2025-12-19T00:00:00Z"), now)).toBe(0);
    expect(fullYears(new Date("2027-01-01T00:00:00Z"), now)).toBe(0);
  });

  it("earns only the highest view milestone, and only with the count shown", () => {
    expect(earnedBadges({ viewCount: 999, showViews: true, now })).toEqual([]);
    expect(earnedBadges({ viewCount: 1000, showViews: true, now })).toEqual(["views1k"]);
    expect(earnedBadges({ viewCount: 250_000, showViews: true, now })).toEqual(["views100k"]);
    expect(earnedBadges({ viewCount: 3_000_000, showViews: true, now })).toEqual(["views1m"]);
    expect(earnedBadges({ viewCount: 3_000_000, showViews: false, now })).toEqual([]);
  });

  it("earns the highest anniversary, and Early supporter during early access", () => {
    expect(earnedBadges({ joinedAt: "2026-01-01", now })).toEqual(["early"]);
    expect(earnedBadges({ joinedAt: "2025-06-01", now })).toEqual(["early", "year1"]);
    expect(earnedBadges({ joinedAt: "2024-06-01", now })).toEqual(["early", "year2"]);
    expect(earnedBadges({ joinedAt: "2019-06-01", now })).toEqual(["early", "year3"]);
    expect(earnedBadges({ now })).toEqual([]);
  });

  it("stops giving Early supporter to accounts made after early access ends", () => {
    const e = earlyAccess as { endedAt: string | null };
    e.endedAt = "2027-03-01T00:00:00Z";
    try {
      expect(earnedBadges({ joinedAt: "2027-02-28T23:00:00Z", now })).toContain("early");
      expect(earnedBadges({ joinedAt: "2027-03-01T00:00:00Z", now })).not.toContain("early");
    } finally {
      e.endedAt = null;
    }
  });

  it("gives team badges by role", () => {
    expect(roleBadges("owner")).toEqual(["founder", "staff"]);
    expect(roleBadges("admin")).toEqual(["staff", "admin"]);
    expect(roleBadges("moderator")).toEqual(["staff", "moderator"]);
    expect(roleBadges("user")).toEqual([]);
    expect(roleBadges(null)).toEqual([]);
  });

  it("orders owned badges by the catalogue and drops the ones taken off", () => {
    const input = {
      team: roleBadges("moderator"),
      granted: ["verified" as const, "developer" as const],
      extras: readExtras({ showViews: true, hiddenBadges: ["early", "views10k"] }),
      viewCount: 12_000,
      joinedAt: "2025-01-01",
      now,
    };
    expect(ownedBadges(input)).toEqual([
      "staff",
      "moderator",
      "developer",
      "verified",
      "early",
      "views10k",
      "year1",
    ]);
    expect(shownBadges(input)).toEqual(["staff", "moderator", "developer", "verified", "year1"]);
  });

  it("keeps only known ids in the hidden list", () => {
    const x = profileExtrasSchema.parse({ hiddenBadges: ["year1", "staff", "x", "cat"] });
    expect(x.hiddenBadges).toEqual(["staff", "year1"]);
    expect(readExtras({ hiddenBadges: "staff" }).hiddenBadges).toEqual([]);
  });

  it("lets staff give only the badges that aren't automatic", () => {
    expect(GRANTED_BADGE_IDS).toContain("developer");
    expect(GRANTED_BADGE_IDS).toContain("tester");
    for (const b of ["founder", "staff", "admin", "moderator", "early", "views1k", "year1"]) {
      expect(GRANTED_BADGE_IDS).not.toContain(b);
    }
  });

  it("describes every badge and how to get it", () => {
    for (const b of Object.values(BADGES)) {
      expect(b.about.length).toBeGreaterThan(5);
      expect(b.unlock.length).toBeGreaterThan(5);
    }
  });
});

describe("the badge next to a name", async () => {
  const { nameBadge } = await import("./badges");
  it("picks the highest one that qualifies", () => {
    expect(nameBadge({ team: ["staff", "moderator"], granted: ["verified", "tester"] })).toBe(
      "moderator",
    );
    expect(nameBadge({ team: [], granted: ["tester", "verified"] })).toBe("verified");
    expect(nameBadge({ team: ["founder", "staff"], granted: [] })).toBe("founder");
  });
  it("skips badges that never show by names, and ones they took off", () => {
    expect(nameBadge({ team: [], granted: ["legend", "supporter", "winner"] })).toBeNull();
    expect(nameBadge({ team: [], granted: ["verified", "tester"], hidden: ["verified"] })).toBe(
      "tester",
    );
    // The general staff badge alone never shows: their role badge does.
    expect(nameBadge({ team: ["staff"], granted: [] })).toBeNull();
  });
});
