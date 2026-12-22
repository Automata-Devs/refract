import { mix } from "@/lib/color";
import { FONT_VARS, HEAD_WEIGHT } from "@/lib/themes";
import { SHARE_IMAGE, type ShareCardInput } from "@/lib/share-image";
import type { Theme } from "@/lib/validation/theme";

const { width: W, height: H } = SHARE_IMAGE;

/**
 * The real family behind a font variable. Next lists a stand-in after it ("Geist Fallback"), made
 * from a system font that Android and Linux don't have. Waiting for that one fails, so it's left
 * out.
 */
function family(font: Theme["font"]) {
  const name = FONT_VARS[font].match(/var\((--[\w-]+)\)/)?.[1];
  const value = name && getComputedStyle(document.documentElement).getPropertyValue(name);
  const first = value?.split(",")[0].trim();
  return first ? `${first}, sans-serif` : "system-ui, sans-serif";
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function cover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * s;
  const ih = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(
    0,
    color +
      Math.round(alpha * 255)
        .toString(16)
        .padStart(2, "0"),
  );
  g.addColorStop(1, color + "00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** The page's pattern, drawn a little larger: the card is seen small. */
function pattern(
  ctx: CanvasRenderingContext2D,
  bg: Extract<Theme["background"], { type: "pattern" }>,
) {
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ctx.strokeStyle = bg.ink;
  const s = Math.max(14, bg.scale * 1.4);
  const dot = (x: number, y: number, r: number) => {
    if (r < 0.4) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (bg.pattern) {
    case "dots":
    case "halftone":
      for (let y = s / 2; y < H + s; y += s)
        for (let x = s / 2; x < W + s; x += s)
          dot(x, y, bg.pattern === "dots" ? s * 0.09 : s * 0.46 * (y / H) ** 1.4);
      return;
    case "stripes":
      ctx.lineWidth = s / 2 / Math.SQRT2;
      for (let x = -H; x < W + H; x += s * Math.SQRT2) {
        ctx.beginPath();
        ctx.moveTo(x, H + 20);
        ctx.lineTo(x + H + 40, -20);
        ctx.stroke();
      }
      return;
    case "checker":
      for (let y = 0; y * s < H; y++)
        for (let x = y % 2; x * s < W; x += 2) ctx.fillRect(x * s, y * s, s, s);
      return;
    case "paper":
      ctx.lineWidth = 1.5;
      for (let x = s; x < W; x += s) ctx.fillRect(x, 0, 1.5, H);
      for (let y = s; y < H; y += s) ctx.fillRect(0, y, W, 1.5);
      return;
    case "rings":
      ctx.lineWidth = 2;
      for (let r = s; r < W; r += s) {
        ctx.beginPath();
        ctx.arc(W / 2, 0, r, 0, Math.PI);
        ctx.stroke();
      }
      return;
    case "rays": {
      const step = ((bg.scale / 4) * Math.PI) / 180;
      for (let a = 0; a < Math.PI * 2; a += step * 2) {
        ctx.beginPath();
        ctx.moveTo(W / 2, H * 0.4);
        ctx.arc(W / 2, H * 0.4, W, a, a + step);
        ctx.fill();
      }
      return;
    }
    case "zigzag":
      for (let y = 0; y < H; y += s)
        for (let x = 0; x < W; x += s) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + s / 2, y + s / 2);
          ctx.lineTo(x + s, y);
          ctx.fill();
        }
  }
}

async function background(ctx: CanvasRenderingContext2D, theme: Theme) {
  const light = theme.mode === "light";
  const base = light ? "#f5f4f0" : "#07080a";
  const bg = theme.background;
  if (bg.type === "solid") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  if (bg.type === "pattern") return pattern(ctx, bg);
  if (bg.type === "gradient") {
    // CSS angles: 0deg points up, 90deg right.
    const a = ((bg.angle - 90) * Math.PI) / 180;
    const len = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a));
    const dx = (Math.cos(a) * len) / 2;
    const dy = (Math.sin(a) * len) / 2;
    const g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
    g.addColorStop(0, bg.from);
    g.addColorStop(1, bg.to);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  if (bg.type === "media" && !/\.(mp4|webm)$/.test(bg.key)) {
    const img = await loadImage(`/media/${bg.key}`);
    if (img) {
      ctx.save();
      if (bg.blur) ctx.filter = `blur(${bg.blur}px)`;
      cover(ctx, img, -20, -20, W + 40, H + 40);
      ctx.restore();
      ctx.fillStyle = `rgb(0 0 0 / ${bg.dim / 100})`;
      ctx.fillRect(0, 0, W, H);
      return;
    }
  }
  if (bg.type === "scene" && bg.scene === "none") return;
  glow(ctx, W * 0.25, -H * 0.1, W * 0.6, theme.accent, light ? 0.35 : 0.4);
  glow(ctx, W * 0.95, H * 0.9, W * 0.5, theme.accent, light ? 0.2 : 0.22);
}

function shapePath(
  ctx: CanvasRenderingContext2D,
  shape: Theme["effects"]["avatarShape"],
  x: number,
  y: number,
  s: number,
) {
  ctx.beginPath();
  if (shape === "square") ctx.rect(x, y, s, s);
  else if (shape === "rounded") ctx.roundRect(x, y, s, s, s * 0.22);
  else if (shape === "hexagon") {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      ctx.lineTo(x + s / 2 + (s / 2) * Math.cos(a), y + s / 2 + (s / 2) * Math.sin(a));
    }
    ctx.closePath();
  } else ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2);
}

/** Breaks text into at most `max` lines that fit `width`, ending with an ellipsis if cut. */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width) line = next;
    else {
      if (line) out.push(line);
      line = w;
    }
    if (out.length === max) break;
  }
  if (out.length < max && line) out.push(line);
  const cut = out.length === max && out.join(" ").length < words.join(" ").length;
  return out.map((l, i) => {
    if (i !== out.length - 1 || (!cut && ctx.measureText(l).width <= width)) return l;
    let s = l;
    while (s && ctx.measureText(`${s}…`).width > width) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  });
}

/** Draws the share card and returns it as a JPEG. Runs in the editor, never on the server. */
export async function drawShareCard(p: ShareCardInput, host: string): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { theme } = p;
  const light = theme.mode === "light";
  const text = theme.style.text ?? (light ? "#111418" : "#ebecee");
  const muted = theme.style.text
    ? mix(theme.style.text, light ? "#ffffff" : "#000000", 0.25)
    : light
      ? "#4b535e"
      : "#a9afb8";
  const font = family(theme.font);
  const headFont = theme.style.heading ?? theme.font;
  const head = `${theme.style.heading ? HEAD_WEIGHT[headFont] : 600}`;
  const headFamily = family(headFont);
  const name =
    theme.style.nameCase === "upper"
      ? p.displayName.toUpperCase()
      : theme.style.nameCase === "lower"
        ? p.displayName.toLowerCase()
        : p.displayName;
  await Promise.allSettled([
    document.fonts.load(`${head} 72px ${headFamily}`, name),
    document.fonts.load(`400 30px ${font}`, p.bio || "a"),
    document.fonts.load(`500 30px ${font}`, p.slug),
  ]);

  await background(ctx, theme);
  if (theme.background.type === "pattern") {
    // Words need a calm surface: the pattern stays visible around it.
    ctx.fillStyle = theme.background.color;
    ctx.beginPath();
    ctx.roundRect(48, 60, W - 96, H - 140, theme.style.radius * 1.5);
    ctx.fill();
  }

  // Avatar
  const size = 260;
  const ax = 96;
  const ay = (H - size) / 2 - 10;
  const avatar = p.avatarKey ? await loadImage(`/media/${p.avatarKey}`) : null;
  if (theme.effects.avatarFrame !== "none") {
    ctx.save();
    shapePath(ctx, theme.effects.avatarShape, ax - 8, ay - 8, size + 16);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  shapePath(ctx, theme.effects.avatarShape, ax, ay, size);
  ctx.clip();
  if (avatar) cover(ctx, avatar, ax, ay, size, size);
  else {
    ctx.fillStyle = light ? "#e4e1da" : "#1b1f25";
    ctx.fillRect(ax, ay, size, size);
    ctx.fillStyle = text;
    ctx.font = `600 120px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      (p.displayName.trim()[0] ?? p.slug[0]).toUpperCase(),
      ax + size / 2,
      ay + size / 2 + 6,
    );
  }
  ctx.restore();

  // Text
  const tx = ax + size + 72;
  const tw = W - tx - 80;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = text;
  let nameSize = 76;
  const nameFont = () => `${head} ${nameSize}px ${headFamily}`;
  ctx.font = nameFont();
  while (nameSize > 44 && ctx.measureText(name).width > tw) {
    nameSize -= 4;
    ctx.font = nameFont();
  }
  const nameLines = lines(ctx, name, tw, 2);
  const bioFont = `400 30px ${font}`;
  ctx.font = bioFont;
  const bioLines = p.bio ? lines(ctx, p.bio, tw, 3) : [];
  const block =
    nameLines.length * nameSize * 1.1 + 52 + (bioLines.length ? 24 + bioLines.length * 42 : 0);
  let y = (H - block) / 2 + nameSize * 0.85 - 10;
  ctx.font = nameFont();
  for (const l of nameLines) {
    ctx.fillText(l, tx, y);
    y += nameSize * 1.1;
  }
  ctx.font = `500 30px ${font}`;
  ctx.fillStyle = theme.accent;
  y += 6;
  ctx.fillText(`@${p.slug}`, tx, y);
  y += 24;
  ctx.font = bioFont;
  ctx.fillStyle = muted;
  for (const l of bioLines) {
    y += 42;
    ctx.fillText(l, tx, y);
  }

  // Footer
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillStyle = muted;
  ctx.textAlign = "right";
  ctx.fillText(`${host}/${p.slug}`, W - 56, H - 44);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, H - 10, W, 10);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
}
