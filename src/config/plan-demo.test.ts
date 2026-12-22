import { describe, expect, it } from "vitest";
import { plusFeaturesIn } from "@/lib/plus";
import { FREE_LOOK, PRISM_LOOK } from "./plan-demo";

describe("the Free and Refract Prism preview", () => {
  it("shows a free page that a free account can really make", () => {
    expect(plusFeaturesIn(FREE_LOOK)).toEqual([]);
  });

  it("shows paid features on the Refract Prism page", () => {
    expect(plusFeaturesIn(PRISM_LOOK)).toEqual([
      "font",
      "headline font",
      "name effect",
      "typed bio",
      "particles",
    ]);
    expect(PRISM_LOOK.background).toMatchObject({ type: "media" });
  });
});
