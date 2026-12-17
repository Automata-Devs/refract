import { describe, expect, it } from "vitest";
import { imageInfo, stripJpegMetadata } from "./image";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];

function riff(chunk: Uint8Array) {
  return bytes("RIFF", le32(chunk.length + 4), "WEBP", [...chunk]);
}

describe("imageInfo", () => {
  it("reads extended WebP dimensions", () => {
    const vp8x = bytes("VP8X", le32(10), [0, 0, 0, 0], le24(399), le24(299), new Array(8).fill(0));
    expect(imageInfo(riff(vp8x))).toEqual({ type: "webp", width: 400, height: 300 });
  });

  it("reads lossy WebP dimensions", () => {
    const vp8 = bytes(
      "VP8 ",
      le32(10),
      [0, 0, 0, 0x9d, 0x01, 0x2a],
      [0x90, 0x01, 0x90, 0x01],
      [0, 0],
    );
    expect(imageInfo(riff(vp8))).toEqual({ type: "webp", width: 400, height: 400 });
  });

  it("rejects truncated or mislabelled WebP", () => {
    const vp8x = bytes("VP8X", le32(10), [0, 0, 0, 0], le24(399), le24(299), new Array(8).fill(0));
    expect(imageInfo(riff(vp8x).subarray(0, 29))).toBeNull();
    expect(imageInfo(bytes("<svg onload=alert(1)>", new Array(40).fill(32)))).toBeNull();
  });

  const jpeg = bytes(
    [0xff, 0xd8],
    [0xff, 0xe1, 0x00, 0x08],
    "Exif",
    [0, 0],
    [0xff, 0xc0, 0x00, 0x0b, 8, 0x01, 0x2c, 0x01, 0x90, 1, 1, 0x11, 0],
    [0xff, 0xda, 0x00, 0x02, 1, 2, 3, 0xff, 0xd9],
  );

  it("reads JPEG dimensions", () => {
    expect(imageInfo(jpeg)).toEqual({ type: "jpeg", width: 400, height: 300 });
  });

  it("strips EXIF from JPEGs and keeps the image data", () => {
    const out = stripJpegMetadata(jpeg);
    expect(out.length).toBe(jpeg.length - 10);
    expect(String.fromCharCode(...out)).not.toContain("Exif");
    expect(imageInfo(out)).toEqual({ type: "jpeg", width: 400, height: 300 });
  });
});
