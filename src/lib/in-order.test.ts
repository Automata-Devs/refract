import { describe, expect, it } from "vitest";
import { inOrder } from "./in-order";

const items = ["a", "b", "c", "d"].map((id) => ({ id }));
const ids = (order: string[]) => inOrder(items, order).map((i) => i.id);

describe("inOrder", () => {
  it("follows the order", () => expect(ids(["d", "b", "a", "c"])).toEqual(["d", "b", "a", "c"]));
  it("keeps new items at the end, in the order they came", () =>
    expect(ids(["b", "a"])).toEqual(["b", "a", "c", "d"]));
  it("ignores items that are gone", () =>
    expect(ids(["x", "d", "c", "b", "a"])).toEqual(["d", "c", "b", "a"]));
  it("leaves the original alone", () => {
    ids(["d", "c", "b", "a"]);
    expect(items[0].id).toBe("a");
  });
});
