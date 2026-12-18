import { describe, expect, it } from "vitest";
import { extractLinks, parseImportUrl } from "./link-import";

describe("parseImportUrl", () => {
  it("accepts profiles on supported services and upgrades to https", () => {
    expect(parseImportUrl("linktr.ee/someone")).toBe("https://linktr.ee/someone");
    expect(parseImportUrl("http://www.solo.to/abc#x")).toBe("https://www.solo.to/abc");
    expect(parseImportUrl("https://studio.carrd.co")).toBe("https://studio.carrd.co/");
  });
  it.each([
    "",
    "linktr.ee",
    "linktr.ee/",
    "https://example.com/someone",
    "https://linktr.ee.evil.com/x",
    "https://user:pw@linktr.ee/x",
    "https://linktr.ee:8443/x",
    "ftp://linktr.ee/x",
    "javascript:alert(1)",
    "carrd.co",
  ])("rejects %j", (u) => {
    expect(parseImportUrl(u)).toBeNull();
  });
});

const page = "https://bio.link/studio";

describe("extractLinks", () => {
  it("reads anchors, keeps order and decodes text", () => {
    const html = `
      <a href="https://bio.link/signup">Make your own</a>
      <a href="https://shop.example.com/" class="btn"><span>Tom &amp; Co</span> <svg><path/></svg></a>
      <a href='mailto:hi@example.com'>Email me</a>
      <a href="https://www.instagram.com/studio" aria-label="Instagram"><svg/></a>
      <a href="#top">Back up</a>
      <a href="javascript:void(0)">Nope</a>
      <a href="/report">Report</a>
      <a href="https://shop.example.com">Duplicate</a>
      <a href="https://cdn.example.com/banner.png">Banner</a>`;
    expect(extractLinks(html, page)).toEqual([
      { title: "Tom & Co", url: "https://shop.example.com/", kind: "link" },
      { title: "Email me", url: "mailto:hi@example.com", kind: "link" },
      { title: "Instagram", url: "https://www.instagram.com/studio", kind: "social" },
    ]);
  });

  it("reads links from embedded page data when the page draws them in the browser", () => {
    const data = {
      props: {
        pageProps: {
          links: [
            { title: "New video", url: "https://www.youtube.com/watch?v=abc" },
            { title: "Tickets", url: "https://tickets.example.org/tour" },
          ],
          socialLinks: [{ type: "TIKTOK", url: "https://www.tiktok.com/@studio" }],
          theme: { font: { name: "Inter", url: "https://fonts.googleapis.com/css2?family=Inter" } },
          avatar: { url: "https://ugc.bio.link/a/b.jpg" },
          unrelated: { url: "https://example.net/x" },
        },
      },
    };
    const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`;
    expect(extractLinks(html, page)).toEqual([
      { title: "New video", url: "https://www.youtube.com/watch?v=abc", kind: "link" },
      { title: "Tickets", url: "https://tickets.example.org/tour", kind: "link" },
      { title: "TikTok", url: "https://www.tiktok.com/@studio", kind: "social" },
    ]);
  });

  it("survives broken JSON and caps titles", () => {
    const long = "x".repeat(200);
    const html = `<script type="application/json">{nope</script><a href="https://a.example">${long}</a>`;
    const [link] = extractLinks(html, page);
    expect(link.title).toHaveLength(80);
  });

  it("strips hidden direction marks from titles", () => {
    const html = `<a href="https://a.example">Shop\u202e now</a>`;
    expect(extractLinks(html, page)[0].title).toBe("Shop now");
  });
});
