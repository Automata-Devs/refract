import { expect, test } from "@playwright/test";
import { SEARCH_PAGES } from "../src/config/search";

const NOINDEX = 'meta[name="robots"][content*="noindex"]';

test("robots.txt lets search engines in and points to the sitemap", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.ok()).toBe(true);
  const text = await res.text();
  expect(text).toMatch(/^Allow: \/$/m);
  expect(text).not.toMatch(/^Disallow: \/$/m);
  expect(text).toMatch(/^Sitemap: http.+\/sitemap\.xml$/m);
});

test("every page in the sitemap can be listed under its own address", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(paths).toEqual([...SEARCH_PAGES]);
  for (const path of paths) {
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res?.status(), path).toBe(200);
    await expect(page.locator(NOINDEX), path).toHaveCount(0);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical!).pathname, path).toBe(path);
  }
});

test("the homepage tells search engines its name", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/link in bio/i);
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  );
  const website = data["@graph"].find((x: { "@type": string }) => x["@type"] === "WebSite");
  expect(website.name).toBe("Refract");
});

test("the about page says what Refract is, what it costs and who makes it", async ({ request }) => {
  // Read without a browser: most AI crawlers don't run scripts.
  const text = (await (await request.get("/about")).text())
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<!--.*?-->|<[^>]+>/g, "")
    .replace(/\s+/g, " ");
  expect(text).toContain("is a free link-in-bio service");
  expect(text).toContain("made by Automata Devs");
  expect(text).toMatch(/€\d/);
});

test("account pages stay out of search", async ({ page }) => {
  for (const path of ["/login", "/signup", "/forgot-password", "/reset-password"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.locator(NOINDEX).first(), path).toBeAttached();
  }
});
