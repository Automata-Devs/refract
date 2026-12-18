import "server-only";
import { extractLinks, parseImportUrl, type ImportedLink } from "@/lib/link-import";

const UA = "Refract/1.0 (+https://refract.owengjaltema2.workers.dev; link import)";
const MAX_BYTES = 2_000_000;
const MAX_HOPS = 3;

type Result = { ok: true; links: ImportedLink[] } | { ok: false; error: string };

async function readCapped(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    html += decoder.decode(value, { stream: true });
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return html + decoder.decode();
}

/**
 * Fetches a public link-in-bio page and lists its links. Only supported services are requested,
 * redirects included, so the address can't point the server anywhere else.
 */
export async function importFromPage(input: string): Promise<Result> {
  let url: string | null = parseImportUrl(input);
  if (!url) {
    return {
      ok: false,
      error: "Paste the address of a page on one of the services listed below.",
    };
  }
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const res: Response = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "text/html" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      if (res.status >= 300 && res.status < 400) {
        const next: string | null = res.headers.get("location");
        url = next ? parseImportUrl(new URL(next, url).toString()) : null;
        if (!url) return { ok: false, error: "That page sends visitors somewhere we can't read." };
        continue;
      }
      if (res.status === 404 || res.status === 410)
        return { ok: false, error: "That page doesn't exist. Check the address." };
      if (!res.ok)
        return { ok: false, error: "That site didn't let us read the page. Try again later." };
      if (!(res.headers.get("content-type") ?? "").includes("text/html"))
        return { ok: false, error: "That address isn't a web page." };
      const links = extractLinks(await readCapped(res), url);
      return links.length
        ? { ok: true, links }
        : { ok: false, error: "We couldn't find any links on that page." };
    }
    return { ok: false, error: "That page redirects too many times." };
  } catch {
    return { ok: false, error: "Couldn't reach that site just now. Try again in a minute." };
  }
}
