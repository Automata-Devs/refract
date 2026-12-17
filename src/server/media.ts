import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** The subset of Workers KV we use. Declared here so we don't depend on generated binding types. */
type MediaStore = {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { metadata?: unknown },
  ): Promise<void>;
  delete(key: string): Promise<void>;
};

export const MEDIA_KEY = /^av-[0-9a-f-]{36}\.(webp|jpg)$/;
export const newAvatarKey = (type: "webp" | "jpeg") =>
  `av-${crypto.randomUUID()}.${type === "jpeg" ? "jpg" : "webp"}`;
export const mediaType = (key: string) => (key.endsWith(".jpg") ? "image/jpeg" : "image/webp");

/** Local filesystem store for `next start` and tests, where no Cloudflare bindings exist. */
function fsStore(): MediaStore {
  const dir = `${process.cwd()}/.media`;
  return {
    async get(key) {
      const { readFile } = await import("node:fs/promises");
      const buf = await readFile(`${dir}/${key}`).catch(() => null);
      return buf ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : null;
    },
    async put(key, value) {
      const { mkdir, writeFile } = await import("node:fs/promises");
      await mkdir(dir, { recursive: true });
      await writeFile(`${dir}/${key}`, new Uint8Array(value));
    },
    async delete(key) {
      const { rm } = await import("node:fs/promises");
      await rm(`${dir}/${key}`, { force: true });
    },
  };
}

async function store(): Promise<MediaStore> {
  if (process.env.MEDIA_FS_FALLBACK === "1") return fsStore();
  const { env } = await getCloudflareContext({ async: true });
  const kv = (env as { MEDIA?: MediaStore }).MEDIA;
  if (!kv) throw new Error("MEDIA binding is not configured");
  return kv;
}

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
