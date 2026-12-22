/** Relative luminance of a "#rrggbb" colour (WCAG). */
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours, 1 to 21. Text needs 4.5, large text and icons 3. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The better of near-black and white for text on a colour. */
export const readableOn = (hex: string) =>
  contrast(hex, "#0b0c0e") >= contrast(hex, "#ffffff") ? "#0b0c0e" : "#ffffff";

/** Mixes two colours in sRGB: `amount` of `b` in `a`, 0 to 1. */
export function mix(a: string, b: string, amount: number) {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(at(a, i) + (at(b, i) - at(a, i)) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** `quiet`, moved towards `text` just far enough to be readable as small text on all `grounds`. */
export function readableQuiet(quiet: string, text: string, grounds: string[]) {
  for (let step = 0; step < 10; step++) {
    const tone = mix(quiet, text, step / 10);
    if (grounds.every((g) => contrast(tone, g) >= 4.6)) return tone;
  }
  return text;
}
