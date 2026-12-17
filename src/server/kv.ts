import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** The subset of Workers KV we use. Declared here so we don't depend on generated binding types. */
export type KvStore = {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  get(key: string, type: "text"): Promise<string | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
};

export type Binding = "MEDIA" | "CACHE";

/**
 * Local filesystem stand-in for `next start` and tests, where no Cloudflare bindings exist.
 * Keys are validated by callers and encoded here, so they can't escape the directory.
 */
function fsStore(binding: Binding): KvStore {
  const dir = `${process.cwd()}/.kv/${binding.toLowerCase()}`;
  const file = (key: string) => `${dir}/${encodeURIComponent(key)}`;
  return {
    async get(key: string, type: "arrayBuffer" | "text") {
      const { readFile } = await import("node:fs/promises");
      const buf = await readFile(file(key)).catch(() => null);
      if (!buf) return null;
      return type === "text"
        ? buf.toString("utf8")
        : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    async put(key, value) {
      const { mkdir, writeFile } = await import("node:fs/promises");
      await mkdir(dir, { recursive: true });
      await writeFile(file(key), typeof value === "string" ? value : new Uint8Array(value));
    },
    async delete(key) {
      const { rm } = await import("node:fs/promises");
      await rm(file(key), { force: true });
    },
  } as KvStore;
}

export async function kv(binding: Binding): Promise<KvStore> {
  if (process.env.KV_FS_FALLBACK === "1") return fsStore(binding);
  const { env } = await getCloudflareContext({ async: true });
  const store = (env as Partial<Record<Binding, KvStore>>)[binding];
  if (!store) throw new Error(`${binding} binding is not configured`);
  return store;
}
