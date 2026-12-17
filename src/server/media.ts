import "server-only";
import { kv } from "./kv";

export const MEDIA_KEY = /^av-[0-9a-f-]{36}\.(webp|jpg)$/;
export const newAvatarKey = (type: "webp" | "jpeg") =>
  `av-${crypto.randomUUID()}.${type === "jpeg" ? "jpg" : "webp"}`;
export const mediaType = (key: string) => (key.endsWith(".jpg") ? "image/jpeg" : "image/webp");

const store = () => kv("MEDIA");

export async function getMedia(key: string) {
  if (!MEDIA_KEY.test(key)) return null;
  return (await store()).get(key, "arrayBuffer");
}

export async function putMedia(key: string, bytes: Uint8Array) {
  if (!MEDIA_KEY.test(key)) throw new Error("Invalid media key");
  await (await store()).put(key, bytes);
}

/** Best effort: a leftover object is harmless, a failed account deletion is not. */
export async function deleteMedia(key: string | null | undefined) {
  if (!key || !MEDIA_KEY.test(key)) return;
  try {
    await (await store()).delete(key);
  } catch (error) {
    console.error("media delete failed", error);
  }
}
