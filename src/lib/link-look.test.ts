import { describe, expect, it } from "vitest";
import { linkLookSchema, PLAIN_LOOK, readLinkLook } from "./link-look";

const image = "im-00000000-0000-4000-8000-000000000000.webp";

describe("link looks", () => {
  it("reads what's stored next to a link's other settings", () => {
    expect(readLinkLook({ lock: "18", image, note: "New single", size: "wide" })).toEqual({
      image,
      note: "New single",
      size: "wide",
    });
  });

  it("falls back per setting, so one bad value doesn't lose the rest", () => {
    expect(readLinkLook(null)).toEqual(PLAIN_LOOK);
    expect(
      readLinkLook({ image: "https://evil.example/x.png", size: "gigantic", note: "Hi" }),
    ).toEqual({ image: null, size: "auto", note: "Hi" });
  });

  it("only accepts pictures uploaded as pictures", () => {
    const ok = (v: string) => linkLookSchema.safeParse({ ...PLAIN_LOOK, image: v }).success;
    expect(ok(image)).toBe(true);
    expect(ok(image.replace("im-", "au-"))).toBe(false);
    // The made-up profiles on the homepage use our own pictures; members can't store that path.
    expect(readLinkLook({ image: "/samples/cover.webp" }).image).toBe("/samples/cover.webp");
    expect(ok("/samples/cover.webp")).toBe(false);
  });
});
