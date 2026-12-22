import { describe, expect, it } from "vitest";
import { placeTiles } from "./profile-links";

const link = (id: string, opts: { featured?: boolean; size?: string } = {}) => ({
  id,
  type: "link",
  title: id,
  url: null,
  featured: opts.featured ?? false,
  data: opts.size ? { size: opts.size } : {},
});
const block = (id: string, type = "embed") => ({
  id,
  type,
  title: id,
  url: null,
  featured: false,
});
const sizes = (...blocks: Parameters<typeof placeTiles>[0]) =>
  Object.fromEntries(placeTiles(blocks));

describe("placeTiles", () => {
  it("pairs tiles and stretches the one left over", () => {
    expect(sizes(link("a"), link("b"), link("c"))).toEqual({ a: "small", b: "small", c: "wide" });
  });

  it("stretches a tile that a full-width block would leave alone", () => {
    expect(sizes(link("a"), block("v"), link("b"), link("c"))).toEqual({
      a: "wide",
      b: "small",
      c: "small",
    });
    expect(sizes(link("a"), block("h", "header"), link("b"))).toEqual({ a: "wide", b: "wide" });
  });

  it("gives featured links the full width and ignores social icons", () => {
    expect(sizes(link("a"), link("f", { featured: true }), link("b"))).toEqual({
      a: "wide",
      f: "wide",
      b: "wide",
    });
    expect(sizes(link("a"), block("s", "social"), link("b"))).toEqual({ a: "small", b: "small" });
  });

  it("puts two small tiles beside a tall one, on either side", () => {
    expect(sizes(link("t", { size: "tall" }), link("a"), link("b"))).toEqual({
      t: "tall",
      a: "small",
      b: "small",
    });
    expect(sizes(link("a"), link("t", { size: "tall" }), link("b"))).toEqual({
      a: "small",
      t: "tall",
      b: "small",
    });
  });

  it("never leaves a hole: a tall tile without enough neighbours changes size", () => {
    expect(sizes(link("t", { size: "tall" }))).toEqual({ t: "large" });
    expect(sizes(link("t", { size: "tall" }), link("a"))).toEqual({ t: "small", a: "small" });
    expect(sizes(link("t", { size: "tall" }), link("w", { size: "wide" }))).toEqual({
      t: "large",
      w: "wide",
    });
  });

  it("falls back to a normal tile for a size it doesn't know", () => {
    expect(sizes(link("a", { size: "huge" }), link("b"))).toEqual({ a: "small", b: "small" });
  });
});
