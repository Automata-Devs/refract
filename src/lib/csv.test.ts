import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes what needs quoting", () => {
    expect(
      toCsv([
        ["a", 1],
        ['say "hi", ok', 2],
      ]),
    ).toBe('\uFEFFa,1\r\n"say ""hi"", ok",2\r\n');
  });

  it("never lets a cell run as a formula", () => {
    const out = toCsv([["=HYPERLINK(1)"], ["+1"], ["-2"], ["@x"], ["\tx"]]);
    expect(out).toBe("\uFEFF'=HYPERLINK(1)\r\n'+1\r\n'-2\r\n'@x\r\n'\tx\r\n");
    expect(toCsv([[-5]])).toBe("\uFEFF-5\r\n");
  });
});
