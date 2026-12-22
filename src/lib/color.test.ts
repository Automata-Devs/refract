import { describe, expect, it } from "vitest";
import { contrast, mix, readableOn } from "./color";

describe("colours", () => {
  it("measures contrast the WCAG way", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(contrast("#d4ff4f", "#d4ff4f")).toBe(1);
  });

  it("puts readable text on any accent", () => {
    expect(readableOn("#d4ff4f")).toBe("#0b0c0e");
    expect(readableOn("#1d2a6b")).toBe("#ffffff");
    for (let i = 0; i < 4096; i += 7) {
      const hex = `#${[8, 4, 0].map((s) => ((i >> s) & 15).toString(16).repeat(2)).join("")}`;
      expect(contrast(hex, readableOn(hex)), hex).toBeGreaterThanOrEqual(4.4);
    }
  });

  it("mixes", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#102030", "#ffffff", 0)).toBe("#102030");
  });
});
