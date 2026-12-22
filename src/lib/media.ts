/*
 * Uploaded media: what can be uploaded where, and how files are recognised. Shared by the
 * upload route, the media route and the editor. Keys are random and never reused, so a key's
 * content never changes.
 */

export const MEDIA_KINDS = {
  av: { label: "avatar", formats: ["webp", "jpg"], maxBytes: 300 * 1024 },
  bg: { label: "background", formats: ["webp", "jpg", "gif", "mp4", "webm"], maxBytes: 20 << 20 },
  bn: { label: "banner", formats: ["webp", "jpg", "gif"], maxBytes: 8 << 20 },
  au: { label: "music", formats: ["mp3", "ogg", "m4a"], maxBytes: 15 << 20 },
  im: { label: "image", formats: ["webp", "jpg", "gif"], maxBytes: 8 << 20 },
} as const;

export type MediaKind = keyof typeof MEDIA_KINDS;
export type MediaFormat = (typeof MEDIA_KINDS)[MediaKind]["formats"][number];

export const MEDIA_TYPES: Record<MediaFormat, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

export const MEDIA_KEY = /^(av|bg|bn|au|im)-[0-9a-f-]{36}\.(webp|jpg|gif|mp4|webm|mp3|ogg|m4a)$/;

/**
 * Where a stored file is served. Made-up profiles on the marketing pages use pictures from
 * /public instead; stored keys always match MEDIA_KEY, so they can never be a path.
 */
export const mediaUrl = (key: string) => (key.startsWith("/samples/") ? key : `/media/${key}`);

export const mediaKind = (key: string) => key.slice(0, 2) as MediaKind;
export const mediaFormat = (key: string) => key.slice(key.lastIndexOf(".") + 1) as MediaFormat;
export const isVideo = (key: string) => /\.(mp4|webm)$/.test(key);

/** Which accept= list a file input should offer for a kind. */
export function acceptFor(kind: MediaKind) {
  const f = MEDIA_KINDS[kind].formats as readonly string[];
  return [
    f.includes("jpg") ? "image/jpeg,image/png,image/webp,image/avif" : "",
    f.includes("gif") ? "image/gif" : "",
    f.includes("mp4") ? "video/mp4,video/webm" : "",
    f.includes("mp3") ? "audio/mpeg,audio/ogg,audio/mp4,audio/x-m4a,.m4a" : "",
  ]
    .filter(Boolean)
    .join(",");
}

const ascii = (b: Uint8Array, o: number, n: number) =>
  b.length >= o + n ? String.fromCharCode(...b.subarray(o, o + n)) : "";

/** Recognises a file by its leading bytes. Never trust the name or the browser's type. */
export function sniff(b: Uint8Array): MediaFormat | null {
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "gif";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    return brand.startsWith("M4A") ? "m4a" : "mp4";
  }
  if (ascii(b, 0, 4) === "OggS") return "ogg";
  if (ascii(b, 0, 3) === "ID3") return "mp3";
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "mp3"; // MPEG audio frame sync
  return null;
}

/** GIF logical screen size, for rejecting absurd dimensions. */
export function gifSize(b: Uint8Array) {
  return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
}

/** Drops a leading ID3v2 tag (title, artist, sometimes cover art or comments) from an MP3. */
export function stripId3(b: Uint8Array): Uint8Array {
  if (ascii(b, 0, 3) !== "ID3" || b.length < 10) return b;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  const footer = b[5] & 0x10 ? 10 : 0;
  const end = 10 + size + footer;
  return end < b.length ? b.subarray(end) : b;
}
