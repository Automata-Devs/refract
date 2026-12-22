import { existsSync, globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { didYouMean, KNOWN_PAGES, typos } from "./did-you-mean";

describe("did you mean", () => {
  it("counts a swap of neighbours as one slip", () => {
    expect(typos("pricing", "pricing")).toBe(0);
    expect(typos("prciing", "pricing")).toBe(1);
    expect(typos("", "abc")).toBe(3);
  });

  it.each([
    ["/pricinh", "/pricing"],
    ["/pricng", "/pricing"],
    ["/prcing", "/pricing"],
    ["/priicng", "/pricing"],
    ["/Pricing", "/pricing"],
    ["/pricing.html", "/pricing"],
    ["/pric", "/pricing"],
    ["/prices", "/pricing"],
    ["/abuot", "/about"],
    ["/logn", "/login"],
    ["/sign-up", "/signup"],
    ["/signin", "/login"],
    ["/badge", "/badges"],
    ["/privcy", "/privacy"],
    ["/dashbord", "/dashboard"],
    ["/dashboard/setings", "/dashboard/settings"],
    ["/dashbord/analitics", "/dashboard/analytics"],
  ])("%s → %s", (typed, page) => expect(didYouMean(typed)).toBe(page));

  it.each([
    "/",
    "/pricing",
    "/kai.runs",
    "/scout",
    "/robert",
    "/nobody_here_12345",
    "/admin",
    "/admn",
    "/constructor",
    "/__proto__",
    "/%3Cscript%3E",
    "/pricing/more/things",
    `/${"p".repeat(5000)}`,
  ])("has nothing to suggest for %s", (typed) => expect(didYouMean(typed)).toBeNull());

  it("only knows pages that exist", () => {
    const pages = globSync("src/app/**/page.tsx").map((f) =>
      f.replace(/^src\/app|\/page\.tsx$/g, "").replace(/\/\([^)]+\)/g, ""),
    );
    expect(existsSync("src/app")).toBe(true);
    expect(KNOWN_PAGES.filter((p) => !pages.includes(p))).toEqual([]);
  });
});
