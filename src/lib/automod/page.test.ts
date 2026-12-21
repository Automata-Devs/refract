import { describe, expect, it } from "vitest";
import { signCron, verifyCron } from "@/lib/cron";
import { checkPage, readPage } from "./page";

const ids = (host: string, html: string) => checkPage(host, readPage(html)).map((h) => h.id);
const login = `<title>Discord | Log in</title><form><input name="p" type='password'></form>`;

describe("link scanner: pages", () => {
  it("reads titles, meta tags, password fields and quick refreshes", () => {
    expect(
      readPage(
        `<title>A &amp; B</title><meta content="Shop" property="og:site_name"><meta name=description content="Hi there"><meta http-equiv="Refresh" content="0; url='/next'">`,
      ),
    ).toEqual({
      title: "A & B",
      siteName: "Shop",
      description: "Hi there",
      hasPassword: false,
      refresh: "/next",
    });
    expect(readPage(`<meta http-equiv="refresh" content="300; url=/">`).refresh).toBeNull();
  });

  it("flags fake logins and pages that say they're another site", () => {
    expect(ids("evil.example", login)).toEqual(["link.page_login"]);
    expect(ids("evil.example", `<meta property="og:site_name" content="PayPal">`)).toEqual([
      "link.page_brand",
    ]);
    expect(ids("prank.example", `<title>Best jumpscare prank</title>`)).toEqual(["link.page_harm"]);
  });

  it("leaves real sites and ordinary pages alone", () => {
    expect(ids("discord.com", login)).toEqual([]);
    expect(ids("me.example", `<title>Sam on Twitch and YouTube</title>`)).toEqual([]);
    expect(ids("shop.example", `<title>Log in</title><input type="password">`)).toEqual([]);
  });
});

describe("cron signature", () => {
  it("accepts its own fresh signature only", async () => {
    const now = Date.now();
    const h = await signCron("s".repeat(32), now);
    expect(await verifyCron("s".repeat(32), h, now)).toBe(true);
    expect(await verifyCron("x".repeat(32), h, now)).toBe(false);
    expect(await verifyCron("s".repeat(32), h, now + 300_000)).toBe(false);
    expect(await verifyCron("s".repeat(32), null)).toBe(false);
    expect(await verifyCron("s".repeat(32), `${now + 1}.${h.split(".")[1]}`, now)).toBe(false);
  });
});
