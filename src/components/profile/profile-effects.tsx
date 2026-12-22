"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Theme } from "@/lib/validation/theme";

type Effects = Theme["effects"];
type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  max: number;
  hue: number;
  spin: number;
};

const COUNT: Record<Effects["particles"], number> = {
  none: 0,
  snow: 90,
  rain: 120,
  stars: 110,
  sparkles: 45,
  fireflies: 28,
  bubbles: 30,
  petals: 35,
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function spawn(kind: Effects["particles"], w: number, h: number, anywhere: boolean): Particle {
  const p: Particle = {
    x: rand(0, w),
    y: anywhere ? rand(0, h) : -10,
    vx: 0,
    vy: 0,
    size: 2,
    life: 0,
    max: Infinity,
    hue: rand(0, 360),
    spin: rand(0, Math.PI * 2),
  };
  switch (kind) {
    case "snow":
      Object.assign(p, { vx: rand(-0.3, 0.3), vy: rand(0.4, 1.2), size: rand(1, 3.2) });
      break;
    case "rain":
      Object.assign(p, { vx: -1.2, vy: rand(9, 14), size: rand(10, 18) });
      break;
    case "stars":
      Object.assign(p, { y: rand(0, h), size: rand(0.6, 1.8), max: rand(120, 400) });
      break;
    case "sparkles":
      Object.assign(p, { y: rand(0, h), size: rand(4, 9), max: rand(60, 140) });
      break;
    case "fireflies":
      Object.assign(p, {
        y: rand(0, h),
        vx: rand(-0.4, 0.4),
        vy: rand(-0.4, 0.4),
        size: rand(1.5, 3),
      });
      break;
    case "bubbles":
      Object.assign(p, {
        y: anywhere ? rand(0, h) : h + 20,
        vx: rand(-0.2, 0.2),
        vy: rand(-1.1, -0.4),
        size: rand(4, 14),
      });
      break;
    case "petals":
      Object.assign(p, { vx: rand(0.2, 0.9), vy: rand(0.6, 1.4), size: rand(5, 9) });
      break;
  }
  return p;
}

function drawParticle(
  ctx: CanvasRenderingContext2D,
  kind: Effects["particles"],
  p: Particle,
  accent: string,
) {
  const fade = Number.isFinite(p.max) ? Math.sin((p.life / p.max) * Math.PI) : 1;
  ctx.globalAlpha = Math.max(0, fade);
  switch (kind) {
    case "snow":
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "rain":
      ctx.strokeStyle = "rgba(170,200,255,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.vx * 1.5, p.y + p.size);
      ctx.stroke();
      break;
    case "stars":
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "sparkles": {
      ctx.fillStyle = accent;
      const s = p.size * fade;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s);
      ctx.quadraticCurveTo(p.x, p.y, p.x + s, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
      ctx.quadraticCurveTo(p.x, p.y, p.x - s, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - s);
      ctx.fill();
      break;
    }
    case "fireflies": {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 5);
      g.addColorStop(0, accent);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(p.spin);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "bubbles":
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "petals":
      ctx.fillStyle = `hsla(${340 + (p.hue % 30)}, 85%, 80%, 0.85)`;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
  }
}

function step(kind: Effects["particles"], p: Particle, w: number, h: number) {
  p.life++;
  p.spin += 0.03;
  if (kind === "fireflies") {
    p.vx += rand(-0.05, 0.05);
    p.vy += rand(-0.05, 0.05);
    p.vx = Math.max(-0.6, Math.min(0.6, p.vx));
    p.vy = Math.max(-0.6, Math.min(0.6, p.vy));
  }
  if (kind === "snow" || kind === "petals") p.x += Math.sin(p.spin) * 0.3;
  p.x += p.vx;
  p.y += p.vy;
  const gone = p.life > p.max || p.y > h + 30 || p.y < -40 || p.x < -40 || p.x > w + 40;
  return !gone;
}

/** Page-wide decorative effects for a public profile. Renders nothing interactive itself. */
export function ProfileEffects({
  effects,
  accent,
  cursorUrl,
  contained = false,
}: {
  effects: Effects;
  accent: string;
  /** The owner's own pointer picture. Replaces `effects.cursor`. */
  cursorUrl?: string;
  /** Inside the dashboard preview: particles only, sized to the parent. */
  contained?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const trailCanvas = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const { particles, trail } = effects;
  const pointerFx = !contained;
  const pointer = cursorUrl ? "default" : effects.cursor;
  const customCursor = pointerFx && pointer !== "default" && pointer !== "crosshair";

  // The browser draws this one itself, so it never lags behind the mouse. It isn't motion, so it
  // also shows for visitors who prefer less of that.
  useEffect(() => {
    if (!pointerFx || !cursorUrl) return;
    const root = document.documentElement;
    root.style.setProperty("--p-pointer", `url("${cursorUrl}") 0 0, auto`);
    root.dataset.pointer = "";
    return () => {
      root.style.removeProperty("--p-pointer");
      delete root.dataset.pointer;
    };
  }, [pointerFx, cursorUrl]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = el.getContext("2d");
    const tctx = trailCanvas.current?.getContext("2d") ?? ctx;
    if (!ctx || !tctx) return;
    const useTrail = pointerFx && trail !== "none" && matchMedia("(pointer: fine)").matches;
    if (particles === "none" && !useTrail) return;

    let w = 0;
    let h = 0;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const resize = () => {
      const box = contained
        ? el.parentElement!.getBoundingClientRect()
        : { width: innerWidth, height: innerHeight };
      w = box.width;
      h = box.height;
      for (const c of [el, trailCanvas.current]) {
        if (!c) continue;
        c.width = w * dpr;
        c.height = h * dpr;
        c.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    addEventListener("resize", resize);

    const scale = contained ? 0.4 : 1;
    const target = Math.round(
      COUNT[particles] * scale * Math.min(1, (w * h) / (1280 * 800) + 0.35),
    );
    const field: Particle[] = Array.from({ length: target }, () => spawn(particles, w, h, true));
    const sparks: Particle[] = [];

    const onMove = (e: PointerEvent) => {
      for (let i = 0; i < (trail === "comet" ? 3 : 1); i++) {
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: rand(-0.6, 0.6),
          vy: trail === "bubbles" ? rand(-1.2, -0.4) : trail === "hearts" ? -0.8 : rand(-0.6, 0.6),
          size: trail === "comet" ? rand(2, 4) : rand(3, 7),
          life: 0,
          max: trail === "comet" ? 24 : 50,
          hue: rand(0, 360),
          spin: 0,
        });
      }
      if (sparks.length > 160) sparks.splice(0, sparks.length - 160);
    };
    if (useTrail) addEventListener("pointermove", onMove, { passive: true });

    let raf = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      if (tctx !== ctx) tctx.clearRect(0, 0, w, h);
      for (let i = field.length - 1; i >= 0; i--) {
        const p = field[i];
        if (!step(particles, p, w, h)) field[i] = spawn(particles, w, h, false);
        drawParticle(ctx, particles, field[i], accent);
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life++;
        s.x += s.vx;
        s.y += s.vy;
        if (s.life > s.max) {
          sparks.splice(i, 1);
          continue;
        }
        const k = 1 - s.life / s.max;
        tctx.globalAlpha = k;
        if (trail === "hearts") {
          tctx.font = `${s.size * 2.2}px system-ui`;
          tctx.fillStyle = accent;
          tctx.fillText("♥", s.x, s.y);
        } else if (trail === "bubbles") {
          tctx.strokeStyle = accent;
          tctx.beginPath();
          tctx.arc(s.x, s.y, s.size * (1.4 - k * 0.4), 0, Math.PI * 2);
          tctx.stroke();
        } else {
          tctx.fillStyle = trail === "sparkle" && s.hue < 160 ? "#ffffff" : accent;
          tctx.beginPath();
          tctx.arc(s.x, s.y, s.size * k, 0, Math.PI * 2);
          tctx.fill();
        }
      }
      tctx.globalAlpha = 1;
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    // Pause while the tab is hidden.
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [particles, trail, accent, contained, pointerFx]);

  // Custom cursor, card tilt and spotlight: fine pointers only.
  useEffect(() => {
    if (!pointerFx) return;
    if (!matchMedia("(pointer: fine)").matches) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const card = document.querySelector<HTMLElement>("[data-profile-card]");
    const dot = cursor.current;
    if (customCursor) document.documentElement.dataset.cursor = pointer;
    if (pointer === "crosshair") document.documentElement.style.cursor = "crosshair";
    let raf = 0;
    let x = -100;
    let y = -100;
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (dot) dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        if (card && (effects.tilt || effects.spotlight)) {
          const r = card.getBoundingClientRect();
          const px = (x - r.left) / r.width;
          const py = (y - r.top) / r.height;
          if (effects.spotlight) {
            card.style.setProperty("--mx", `${px * 100}%`);
            card.style.setProperty("--my", `${py * 100}%`);
          }
          if (effects.tilt) {
            const inside = px >= -0.1 && px <= 1.1 && py >= -0.1 && py <= 1.1;
            card.style.transform = inside
              ? `perspective(1200px) rotateX(${(0.5 - py) * 5}deg) rotateY(${(px - 0.5) * 5}deg)`
              : "";
          }
        }
      });
    };
    addEventListener("pointermove", onMove, { passive: true });
    if (card && effects.tilt) card.style.transition = "transform 0.25s ease-out";
    return () => {
      removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
      delete document.documentElement.dataset.cursor;
      document.documentElement.style.cursor = "";
      if (card) card.style.transform = "";
    };
  }, [pointerFx, customCursor, pointer, effects.tilt, effects.spotlight]);

  return (
    <>
      {/* Particles sit behind the card; the cursor trail draws over everything. */}
      <canvas
        ref={canvas}
        aria-hidden
        className={cn("pointer-events-none inset-0 -z-[5]", contained ? "absolute" : "fixed")}
      />
      {pointerFx && trail !== "none" ? (
        <canvas ref={trailCanvas} aria-hidden className="pointer-events-none fixed inset-0 z-50" />
      ) : null}
      {customCursor ? (
        <div ref={cursor} aria-hidden className={`p-cursor p-cursor-${pointer}`} />
      ) : null}
    </>
  );
}
