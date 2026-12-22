// Renders design/samples.html to public/samples/*.webp: node design/samples.mjs
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("..", import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
await page.goto(`file://${root}design/samples.html`);
for (const el of await page.locator(".art").all()) {
  const id = await el.getAttribute("id");
  const png = (await el.screenshot()).toString("base64");
  const webp = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    // Drawn larger than they're ever shown on a phone, so they're saved at four fifths.
    const c = Object.assign(document.createElement("canvas"), {
      width: img.width * 0.8,
      height: img.height * 0.8,
    });
    const paint = c.getContext("2d");
    paint.imageSmoothingQuality = "high";
    paint.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/webp", 0.74).split(",")[1];
  }, png);
  const bytes = Buffer.from(webp, "base64");
  writeFileSync(`${root}public/samples/${id}.webp`, bytes);
  console.log(id, Math.round(bytes.length / 1024), "KB");
}
await page.setViewportSize({ width: 1700, height: 1300 });
await page.addStyleTag({ content: "body{display:flex;flex-wrap:wrap;gap:8px;zoom:.5}" });
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
await browser.close();
