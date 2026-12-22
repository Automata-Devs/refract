// Draws the proposal and a preview sheet: node design/discord-emoji/solid/preview.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { ICONS, STYLES, svg } from "./art.mjs";

const out = "design/discord-emoji/solid";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 128, height: 128 } });
const NAMES = { refract: "1. Refract", discord: "2. Discord", mix: "3. Mix of both" };
for (const style of Object.keys(STYLES)) {
  mkdirSync(`${out}/${style}`, { recursive: true });
  const uri = {};
  for (const [name, icon] of Object.entries(ICONS)) {
    await page.setContent(
      `<style>body{margin:0;background:transparent}svg{display:block;width:128px;height:128px}</style>${svg(name, icon, style)}`,
    );
    const png = await page.locator("svg").screenshot({ omitBackground: true });
    writeFileSync(`${out}/${style}/${name}.png`, png);
    uri[name] = `data:image/png;base64,${png.toString("base64")}`;
  }
  const e = (n, s = 22) =>
    `<img src="${uri[n]}" width="${s}" height="${s}" style="vertical-align:-5px">`;
  const msg = (lines) =>
    `<div class="m"><div class="a">R</div><div><b class="n">Refract</b> <i>APP</i>${lines.map((l) => `<div>${l}</div>`).join("")}</div></div>`;
  const theme = (cls) =>
    `<section class="${cls}">${cls === "dark" ? `<h1>${NAMES[style]}</h1>` : ""}<div class="grid">${Object.keys(
      ICONS,
    )
      .map((n) => `<figure>${e(n, 48)}<figcaption>${n}</figcaption></figure>`)
      .join("")}</div><div class="chat"><div>${msg([
      `${e("ban")} <b>spammer</b>: banned (case #12).`,
      `${e("timeout")} <b>loud</b>: timed out (case #13).`,
      `${e("trash")} Deleted 24 messages.`,
      `${e("lock")} <b>This channel is locked.</b>`,
    ])}</div><div>${msg([
      `${e("levelup")} <u>@nova</u> reached level 10!`,
      `${e("first")} nova &nbsp;${e("second")} echo &nbsp;${e("third")} iris`,
      `${e("join")} <u>@sol</u> · member #128`,
      `<span class="btn p">${e("gift", 18)} Enter</span><span class="btn">${e("ticket", 18)} Open a ticket</span>`,
    ])}</div></div></section>`;
  const sheet = await browser.newPage({
    viewport: { width: 820, height: 600 },
    deviceScaleFactor: 2,
  });
  await sheet.setContent(`<style>h1{font-size:24px;margin:0 0 20px;color:#fff}*{box-sizing:border-box}body{margin:0;font:15px/1.65 "gg sans",Inter,system-ui,sans-serif}section{padding:26px 30px}
.dark{background:#313338;color:#dbdee1}.light{background:#fff;color:#313338}.grid{display:grid;grid-template-columns:repeat(8,1fr);gap:16px 0}figure{margin:0;text-align:center}figcaption{font-size:12px;opacity:.75;margin-top:2px}
.chat{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px}.m{display:flex;gap:14px}.a{width:40px;height:40px;border-radius:50%;background:#0c0e11;color:#fff;display:grid;place-items:center;font-weight:700;flex:none}i{font:600 10px sans-serif;background:#5865f2;color:#fff;border-radius:3px;padding:2px 4px;vertical-align:2px}u{text-decoration:none;background:#5865f24d;border-radius:3px;padding:0 2px}
.btn{display:inline-block;background:#4e5058;color:#fff;border-radius:8px;padding:4px 14px;margin:6px 8px 0 0;font-size:14px}.p{background:#5865f2}</style>${theme("dark")}${theme("light")}`);
  await sheet.screenshot({
    path: `${out}/preview-${Object.keys(STYLES).indexOf(style) + 1}-${style}.png`,
    fullPage: true,
  });
  await sheet.close();
}
await browser.close();
