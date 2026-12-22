import { describe, expect, it } from "vitest";
import { acceptFor, gifSize, MEDIA_KEY, pngSize, sniff, stripId3 } from "./media";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );

describe("sniff", () => {
  it("recognises each allowed format by its magic bytes", () => {
    expect(sniff(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("webp");
    expect(sniff(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(sniff(bytes("GIF89a", [1, 0, 1, 0]))).toBe("gif");
    expect(sniff(bytes([0x1a, 0x45, 0xdf, 0xa3]))).toBe("webm");
    expect(sniff(bytes([0, 0, 0, 0x20], "ftypisom"))).toBe("mp4");
    expect(sniff(bytes([0, 0, 0, 0x20], "ftypM4A "))).toBe("m4a");
    expect(sniff(bytes("OggS"))).toBe("ogg");
    expect(sniff(bytes("ID3", [4, 0, 0]))).toBe("mp3");
    expect(sniff(bytes([0xff, 0xfb, 0x90]))).toBe("mp3");
    expect(sniff(bytes([0xff, 0xf1, 0x50]))).toBeNull(); // raw AAC
  });

  it("rejects anything else, whatever the file is called", () => {
    expect(sniff(bytes("<svg xmlns"))).toBeNull();
    expect(sniff(bytes("<!DOCTYPE html>"))).toBeNull();
    expect(sniff(bytes("%PDF-1.7"))).toBeNull();
    expect(sniff(bytes([0x89], "PNG"))).toBeNull();
  });
});

describe("stripId3", () => {
  it("removes the tag (which can hold names and cover art) and keeps the audio", () => {
    const tag = bytes("ID3", [4, 0, 0, 0, 0, 0, 5], "TITLE");
    const audio = bytes([0xff, 0xfb, 0x90, 0x00]);
    const out = stripId3(new Uint8Array([...tag, ...audio]));
    expect([...out]).toEqual([...audio]);
  });

  it("leaves untagged or truncated files alone", () => {
    const audio = bytes([0xff, 0xfb, 0x90, 0x00]);
    expect(stripId3(audio)).toBe(audio);
    const broken = bytes("ID3", [4, 0, 0, 0, 0, 0x7f, 0x7f]);
    expect(stripId3(broken)).toBe(broken);
  });
});

it("recognises a PNG and reads its size", () => {
  const png = bytes([0x89], "PNG\r\n\x1a\n", [0, 0, 0, 13], "IHDR", [0, 0, 0, 48, 0, 0, 1, 0]);
  expect(sniff(png)).toBe("png");
  expect(pngSize(png)).toEqual({ width: 48, height: 256 });
  expect(pngSize(png.subarray(0, 14))).toBeNull();
});

it("offers pictures only where moving backgrounds aren't included", () => {
  expect(acceptFor("bg")).toContain("video/mp4");
  expect(acceptFor("au")).toMatch(/^audio\/\*,/); // not a list of names: phones differ
  expect(acceptFor("bg", true)).toBe("image/jpeg,image/png,image/webp,image/avif");
  expect(acceptFor("cu")).toBe("image/jpeg,image/png,image/webp,image/avif");
});

it("reads GIF dimensions", () => {
  expect(gifSize(bytes("GIF89a", [0x40, 0x01, 0xf0, 0x00]))).toEqual({ width: 320, height: 240 });
});

it("only accepts well-formed media keys", () => {
  const id = "0b6f1c1e-6a3e-4b8e-9a51-0f0c2a1d9e77";
  expect(MEDIA_KEY.test(`im-${id}.webp`)).toBe(true);
  expect(MEDIA_KEY.test(`im-${id}.svg`)).toBe(false);
  expect(MEDIA_KEY.test(`../im-${id}.webp`)).toBe(false);
  expect(MEDIA_KEY.test(`xx-${id}.webp`)).toBe(false);
});
