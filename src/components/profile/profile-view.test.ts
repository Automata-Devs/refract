import { describe, expect, it } from "vitest";
import { loneTiles } from "./profile-view";

const link = (id: string, featured = false) => ({
  id,
  type: "link",
  title: id,
  url: null,
  featured,
});
const wide = (id: string, type = "embed") => ({ id, type, title: id, url: null, featured: false });

describe("loneTiles", () => {
  it("pairs tiles and stretches the one left over", () => {
    expect([...loneTiles([link("a"), link("b"), link("c")])]).toEqual(["c"]);
  });

  it("stretches a tile that a full-width block would leave alone", () => {
    expect([...loneTiles([link("a"), wide("v"), link("b"), link("c")])]).toEqual(["a"]);
    expect([...loneTiles([link("a"), wide("h", "header"), link("b")])]).toEqual(["a", "b"]);
  });

  it("treats featured links as full width and ignores social icons", () => {
    expect([...loneTiles([link("a"), link("f", true), link("b")])]).toEqual(["a", "b"]);
    expect([...loneTiles([link("a"), wide("s", "social"), link("b")])]).toEqual([]);
  });
});
