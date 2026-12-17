import { describe, expect, it } from "vitest";
import { countryOf, deviceOf, isBot, referrerHostOf, visitorHash } from "./analytics";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("analytics helpers", () => {
  it("filters crawlers, unfurlers and scripts", () => {
    expect(isBot(chrome)).toBe(false);
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(
      true,
    );
    expect(isBot("Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)")).toBe(true);
    expect(isBot("curl/8.5.0")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(chrome.replace("Chrome", "HeadlessChrome"))).toBe(true);
    expect(isBot(chrome.replace("Chrome", "HeadlessChrome"), true)).toBe(false);
  });

  it("buckets devices", () => {
    expect(deviceOf(chrome)).toBe("desktop");
    expect(deviceOf(iphone)).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")).toBe("tablet");
  });

  it("keeps only the referring host", () => {
    expect(referrerHostOf("https://www.youtube.com/watch?v=secret&email=a@b.c", "refract.to")).toBe(
      "youtube.com",
    );
    expect(referrerHostOf("https://refract.to/dashboard", "refract.to")).toBeNull();
    expect(referrerHostOf("javascript:alert(1)", "refract.to")).toBeNull();
    expect(referrerHostOf("qr", "refract.to")).toBe("qr");
    expect(referrerHostOf({}, "refract.to")).toBeNull();
  });

  it("drops unknown countries", () => {
    expect(countryOf("nl")).toBe("NL");
    expect(countryOf("T1")).toBeNull();
    expect(countryOf("XX")).toBeNull();
    expect(countryOf("<script>")).toBeNull();
  });

  it("hashes visitors without exposing inputs", async () => {
    const a = await visitorHash(["salt", "1.2.3.4", chrome, "p1"]);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toContain("1.2.3.4");
    expect(await visitorHash(["salt", "1.2.3.4", chrome, "p2"])).not.toBe(a);
  });
});
