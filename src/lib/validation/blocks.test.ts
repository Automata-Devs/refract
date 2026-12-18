import { describe, expect, it } from "vitest";
import { contentBlockSchema, fromBlockRow, toBlockRow } from "./blocks";

const key = (k = "im") => `${k}-0b6f1c1e-6a3e-4b8e-9a51-0f0c2a1d9e77.webp`;

describe("content blocks", () => {
  it("round-trips through the block columns", () => {
    const samples = [
      { type: "text", title: "About", body: "Hello **there**" },
      { type: "image", title: "Cover", key: key(), alt: "A cover", href: "https://example.com/" },
      { type: "gallery", title: "", layout: "carousel", images: [{ key: key(), alt: "" }] },
      { type: "countdown", title: "Launch", at: "2030-01-01T10:00:00.000Z", doneText: "" },
      { type: "divider", style: "dots" },
      { type: "faq", title: "FAQ", items: [{ q: "Why?", a: "Because." }] },
    ];
    for (const s of samples) {
      const parsed = contentBlockSchema.parse(s);
      const row = toBlockRow(parsed);
      expect(row.data).not.toHaveProperty("title");
      expect(row.data).not.toHaveProperty("type");
      expect(fromBlockRow(row)).toEqual(parsed);
    }
  });

  it("keeps an image's link in the url column, where the safety scanner and /go see it", () => {
    const row = toBlockRow(
      contentBlockSchema.parse({ type: "image", key: key(), href: "example.com/shop" }),
    );
    expect(row.url).toBe("https://example.com/shop");
    expect(row.data).not.toHaveProperty("href");
  });

  it("only accepts uploaded image keys, never URLs or other kinds", () => {
    for (const bad of ["https://evil.test/x.png", key("bg"), key("av"), "im-../../x.webp"]) {
      expect(contentBlockSchema.safeParse({ type: "image", key: bad }).success).toBe(false);
    }
  });

  it("refuses unsafe image links and oversized content", () => {
    expect(
      contentBlockSchema.safeParse({ type: "image", key: key(), href: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(contentBlockSchema.safeParse({ type: "text", body: "x".repeat(2001) }).success).toBe(
      false,
    );
    expect(
      contentBlockSchema.safeParse({
        type: "gallery",
        images: Array.from({ length: 13 }, () => ({ key: key() })),
      }).success,
    ).toBe(false);
    expect(contentBlockSchema.safeParse({ type: "faq", items: [] }).success).toBe(false);
  });

  it("strips control characters", () => {
    const b = contentBlockSchema.parse({ type: "text", body: "hi\u202ethere" });
    expect(b.type === "text" && b.body).toBe("hithere");
  });

  it("drops stored blocks that no longer validate instead of crashing the page", () => {
    expect(fromBlockRow({ type: "image", title: "", url: null, data: { key: 42 } })).toBeNull();
  });
});

describe("card blocks", () => {
  it("keep the link in the url column and accept only repos and invites", () => {
    const row = toBlockRow(contentBlockSchema.parse({ type: "card", url: "github.com/a/b" }));
    expect(row).toMatchObject({ type: "card", url: "https://github.com/a/b", data: {} });
    expect(contentBlockSchema.safeParse({ type: "card", url: "example.com" }).success).toBe(false);
  });
});
