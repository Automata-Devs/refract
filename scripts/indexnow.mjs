// Tells Bing and the other IndexNow search engines that the site's pages are new or changed.
// Google doesn't take part; it reads sitemap.xml. Run after a deploy: node scripts/indexnow.mjs
import { readdirSync } from "node:fs";

const origin = "https://refractbio.cc";
// The key is public by design: serving it at this address proves the site is ours.
const key = readdirSync("public")
  .find((f) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.txt$/.test(f))
  ?.replace(".txt", "");
if (!key) throw new Error("No IndexNow key file in public/");

const sitemap = await fetch(`${origin}/sitemap.xml`);
if (!sitemap.ok) throw new Error(`sitemap.xml answered ${sitemap.status}`);
const urlList = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(origin).host, key, urlList }),
});
console.log(`${urlList.length} pages sent: ${res.status} ${await res.text()}`);
if (!res.ok) process.exitCode = 1;
