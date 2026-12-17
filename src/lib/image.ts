/*
 * Minimal image header readers for uploads. The browser re-encodes avatars before upload, but the
 * server can't trust that, so it checks the format and size here before anything is stored.
 */

export type ImageInfo = { type: "webp" | "jpeg"; width: number; height: number };

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));

function webpInfo(b: Uint8Array): ImageInfo | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null;
  const riffSize = (b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) >>> 0;
  if (riffSize + 8 !== b.length) return null;
  const u24 = (o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8X") return { type: "webp", width: u24(24) + 1, height: u24(27) + 1 };
  if (chunk === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    const width = (b[26] | (b[27] << 8)) & 0x3fff;
    const height = (b[28] | (b[29] << 8)) & 0x3fff;
    return { type: "webp", width, height };
  }
  if (chunk === "VP8L" && b[20] === 0x2f) {
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { type: "webp", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** Walks JPEG segments up to the image data. Returns the frame size and the byte ranges to keep. */
function jpegSegments(b: Uint8Array) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let o = 2;
  let size: { width: number; height: number } | null = null;
  const drop: [number, number][] = [];
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) return null;
    const marker = b[o + 1];
    if (marker === 0xda) return size ? { size, drop } : null; // start of scan
    const len = (b[o + 2] << 8) | b[o + 3];
    if (len < 2 || o + 2 + len > b.length) return null;
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof && len >= 7) {
      size = { height: (b[o + 5] << 8) | b[o + 6], width: (b[o + 7] << 8) | b[o + 8] };
    }
    // APP1–APP15 and comments carry EXIF (GPS, device), XMP and other metadata.
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) drop.push([o, o + 2 + len]);
    o += 2 + len;
  }
  return null;
}

export function imageInfo(b: Uint8Array): ImageInfo | null {
  const webp = webpInfo(b);
  if (webp) return webp;
  const jpeg = jpegSegments(b);
  return jpeg ? { type: "jpeg", ...jpeg.size } : null;
}

/** Removes metadata segments from a JPEG. Returns the input unchanged for other formats. */
export function stripJpegMetadata(b: Uint8Array): Uint8Array {
  const jpeg = jpegSegments(b);
  if (!jpeg || jpeg.drop.length === 0) return b;
  const parts: Uint8Array[] = [];
  let from = 0;
  for (const [start, end] of jpeg.drop) {
    parts.push(b.subarray(from, start));
    from = end;
  }
  parts.push(b.subarray(from));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
