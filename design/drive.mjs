// Draws public/samples/drive.mp4, the seamless 6 s loop behind the Refract Prism preview. Needs
// ffmpeg: node design/drive.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = fileURLToPath(new URL("../public/samples/drive.mp4", import.meta.url));
const W = 540,
  H = 960,
  FPS = 24,
  N = 144;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H } });
await p.setContent(`<canvas id=c width=${W} height=${H}></canvas>`);
await p.evaluate(
  ({ W, H, N }) => {
    const c = document.getElementById("c"),
      x = c.getContext("2d");
    let s = 7;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({ length: 90 }, () => ({
      x: R() * W,
      y: R() * H * 0.25,
      r: 0.5 + R() * 1.3,
      k: 1 + Math.floor(R() * 3),
      o: R() * 6.28,
    }));
    const ridge = (n, a) =>
      Array.from({ length: n + 1 }, (_, i) => [(i * W) / n, a * (0.35 + 0.65 * R())]);
    const far = ridge(9, 74),
      near = ridge(7, 44);
    const Y = H * 0.272;
    window.draw = (f) => {
      const t = f / N,
        tau = Math.PI * 2;
      let g = x.createLinearGradient(0, 0, 0, Y);
      g.addColorStop(0, "#0b0524");
      g.addColorStop(0.45, "#2a0c57");
      g.addColorStop(0.78, "#a3216f");
      g.addColorStop(1, "#ff7a4d");
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      for (const a of stars) {
        x.globalAlpha =
          (0.35 + 0.6 * (0.5 + 0.5 * Math.sin(tau * t * a.k + a.o))) * (1 - a.y / (H * 0.27));
        x.fillStyle = "#fff";
        x.beginPath();
        x.arc(a.x, a.y, a.r, 0, 7);
        x.fill();
      }
      x.globalAlpha = 1;
      // a shooting star once a loop
      const q = (t - 0.15) / 0.13;
      if (q > 0 && q < 1) {
        const sx = 80 + q * 330,
          sy = 22 + q * 95;
        const l = x.createLinearGradient(sx - 90, sy - 33, sx, sy);
        l.addColorStop(0, "rgba(255,255,255,0)");
        l.addColorStop(1, "rgba(255,255,255," + Math.sin(q * Math.PI) + ")");
        x.strokeStyle = l;
        x.lineWidth = 2.2;
        x.beginPath();
        x.moveTo(sx - 90, sy - 33);
        x.lineTo(sx, sy);
        x.stroke();
      }
      // glow and striped sun
      const cx = W / 2,
        cy = Y - 88,
        r = 124;
      g = x.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 2.5);
      g.addColorStop(0, "rgba(255,140,90," + (0.55 + 0.08 * Math.sin(tau * t)) + ")");
      g.addColorStop(1, "rgba(255,80,140,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, W, Y);
      x.save();
      x.beginPath();
      x.arc(cx, cy, r, 0, 7);
      x.clip();
      g = x.createLinearGradient(0, cy - r, 0, cy + r);
      g.addColorStop(0, "#fff0a0");
      g.addColorStop(0.45, "#ffab52");
      g.addColorStop(1, "#ff2e88");
      x.beginPath();
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      x.globalCompositeOperation = "source-over";
      for (let i = 0; i < 9; i++) {
        const v = ((i + t * 2) / 9) % 1,
          y = cy - r * 0.15 + v * r * 1.2,
          h = 2 + v * 15;
        x.fillStyle = "rgba(150,28,112," + Math.min(1, v * 4) + ")";
        x.fillRect(cx - r, y, 2 * r, h);
      }
      x.restore();
      const hill = (pts, col, edge) => {
        x.beginPath();
        x.moveTo(0, Y);
        pts.forEach(([a, h]) => {
          x.lineTo(a, Y - h * ((Math.abs(a - cx) / cx) * 0.85 + 0.15));
        });
        x.lineTo(W, Y);
        x.closePath();
        x.fillStyle = col;
        x.fill();
        x.strokeStyle = edge;
        x.lineWidth = 1.5;
        x.stroke();
      };
      hill(far, "#4a1263", "rgba(255,120,190,.5)");
      hill(near, "#1d0838", "rgba(120,190,255,.55)");
      // floor
      g = x.createLinearGradient(0, Y, 0, H);
      g.addColorStop(0, "#4a0f66");
      g.addColorStop(0.14, "#200845");
      g.addColorStop(1, "#080317");
      x.fillStyle = g;
      x.fillRect(0, Y, W, H - Y);
      x.save();
      x.beginPath();
      x.rect(0, Y, W, H - Y);
      x.clip();
      const line = (w, a) => {
        x.lineWidth = w;
        x.strokeStyle = "rgba(255,92,190," + a + ")";
      };
      for (const [w, a] of [
        [6, 0.09],
        [1.5, 0.42],
      ]) {
        line(w, a);
        for (let i = -16; i <= 16; i++) {
          x.beginPath();
          x.moveTo(cx + i * 9, Y);
          x.lineTo(cx + i * 150, H);
          x.stroke();
        }
        for (let i = 0; i < 16; i++) {
          const z = i + 1 - ((t * 6) % 1),
            y = Y + ((H - Y) / (z * 0.75 + 0.25)) * 0.92;
          x.globalAlpha = Math.min(1, (y - Y) / 110);
          x.beginPath();
          x.moveTo(0, y);
          x.lineTo(W, y);
          x.stroke();
          x.globalAlpha = 1;
        }
      }
      x.restore();
      g = x.createLinearGradient(0, Y - 14, 0, Y + 14);
      g.addColorStop(0, "rgba(255,200,170,0)");
      g.addColorStop(0.5, "rgba(255,225,200,.9)");
      g.addColorStop(1, "rgba(255,120,190,0)");
      x.fillStyle = g;
      x.fillRect(0, Y - 14, W, 28);
      return c.toDataURL("image/jpeg", 0.95).slice(23);
    };
  },
  { W, H, N },
);
const ff = spawn(
  "ffmpeg",
  [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-framerate",
    FPS,
    "-c:v",
    "mjpeg",
    "-i",
    "-",
    "-c:v",
    "libx264",
    "-preset",
    "veryslow",
    "-crf",
    "30",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    OUT,
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
for (let f = 0; f < N; f++) {
  const d = Buffer.from(await p.evaluate((f) => draw(f), f), "base64");
  ff.stdin.write(d);
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await b.close();
