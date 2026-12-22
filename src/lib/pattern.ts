import type { CSSProperties } from "react";
import type { Theme } from "./validation/theme";

type Pattern = Extract<Theme["background"], { type: "pattern" }>;

/**
 * Pattern backgrounds as plain CSS gradients: nothing to download, sharp on every screen. Only
 * validated colours and a number go in.
 */
export function patternStyle({ pattern, color, ink, scale: s }: Pattern): CSSProperties {
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  const base = { backgroundColor: color };
  switch (pattern) {
    case "dots":
      return {
        ...base,
        backgroundImage: `radial-gradient(${ink} ${px(s * 0.09)}, transparent ${px(s * 0.09 + 0.6)})`,
        backgroundSize: `${px(s)} ${px(s)}`,
      };
    // Drawn by the background as two layers, so the dots can fade in size down the page.
    case "halftone":
      return base;
    case "stripes":
      return {
        ...base,
        backgroundImage: `repeating-linear-gradient(135deg, ${ink} 0 ${px(s / 2)}, transparent ${px(s / 2)} ${px(s)})`,
      };
    case "checker":
      return {
        ...base,
        backgroundImage: `conic-gradient(${ink} 25%, transparent 0 50%, ${ink} 0 75%, transparent 0)`,
        backgroundSize: `${px(s * 2)} ${px(s * 2)}`,
      };
    case "rays":
      return {
        ...base,
        backgroundImage: `repeating-conic-gradient(from 0deg at 50% 38%, ${ink} 0 ${px(s / 4).replace("px", "deg")}, transparent 0 ${px(s / 2).replace("px", "deg")})`,
      };
    case "rings":
      return {
        ...base,
        backgroundImage: `repeating-radial-gradient(circle at 50% 0%, ${ink} 0 1.5px, transparent 2px ${px(s)})`,
      };
    case "paper":
      return {
        ...base,
        backgroundImage: `linear-gradient(${ink} 1px, transparent 1px), linear-gradient(90deg, ${ink} 1px, transparent 1px)`,
        backgroundSize: `${px(s)} ${px(s)}`,
      };
    case "zigzag":
      return {
        ...base,
        backgroundImage: `linear-gradient(135deg, ${ink} 25%, transparent 25%), linear-gradient(225deg, ${ink} 25%, transparent 25%)`,
        backgroundSize: `${px(s)} ${px(s)}`,
      };
  }
}

/** The dots of a halftone at three sizes, each shown in its own band of the page. */
export function halftoneLayers({ ink, scale: s }: Pattern): CSSProperties[] {
  return [0.42, 0.28, 0.14].map((r, i) => {
    const mask = [
      "linear-gradient(transparent 62%, black 88%)",
      "linear-gradient(transparent 38%, black 62%, transparent 88%)",
      "linear-gradient(transparent 12%, black 38%, transparent 62%)",
    ][i];
    return {
      backgroundImage: `radial-gradient(${ink} ${s * r}px, transparent ${s * r + 0.6}px)`,
      backgroundSize: `${s}px ${s}px`,
      maskImage: mask,
      WebkitMaskImage: mask,
    };
  });
}

/** One-line version for small swatches. */
export function patternSwatch(bg: Pattern): CSSProperties {
  const small = { ...bg, scale: Math.max(8, Math.round(bg.scale / 2.5)) };
  return patternStyle(small.pattern === "halftone" ? { ...small, pattern: "dots" } : small);
}
