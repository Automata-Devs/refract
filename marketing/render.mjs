// Renders commercial.html frame by frame. Usage: node render.mjs <outdir> <fps> [onlyTimes,comma]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const [out, fps = "30", only, dur = "20"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = path.dirname(new URL(import.meta.url).pathname);
const srv = createServer(async (q, r) => { try { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(4711);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto("http://localhost:4711/commercial.html");
await p.waitForFunction(() => window.ready === true);
await p.evaluate(() => document.fonts.ready);
const times = only ? only.split(",").map(Number) : Array.from({ length: Math.round(+dur * +fps) }, (_, i) => i / +fps);
let n = 0;
for (const t of times) {
  await p.evaluate((t) => window.render(t), t);
  await p.screenshot({ path: `${out}/f${String(n++).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 });
}
await b.close(); srv.close();
console.log("frames", n);
