import { platformOf } from "@/lib/platforms";
import { LINK_TITLE_MAX } from "@/lib/validation/profile";

/**
 * Link-in-bio services we import from. Only these hosts are ever fetched, so a pasted address
 * can't make the server request an internal or arbitrary site.
 */
export const IMPORT_SOURCES = [
  { host: "linktr.ee", name: "Linktree" },
  { host: "beacons.ai", name: "Beacons" },
  { host: "bio.link", name: "bio.link" },
  { host: "allmylinks.com", name: "AllMyLinks" },
  { host: "solo.to", name: "solo.to" },
  { host: "lnk.bio", name: "Lnk.Bio" },
  { host: "campsite.bio", name: "Campsite" },
  { host: "taplink.cc", name: "Taplink" },
  { host: "carrd.co", name: "Carrd", subdomains: true },
  { host: "guns.lol", name: "guns.lol" },
  { host: "noiz.bio", name: "Noiz" },
] as const satisfies readonly { host: string; name: string; subdomains?: boolean }[];

const ROOTS: readonly string[] = IMPORT_SOURCES.map((s) => s.host);

/** The service itself or its asset hosts (CDNs, image servers), never a creator's link. */
const isServiceHost = (host: string) => ROOTS.some((r) => host === r || host.endsWith(`.${r}`));

const NOISE_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "schema.org",
  "w3.org",
  "googletagmanager.com",
  "google-analytics.com",
]);
const ASSET =
  /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|json|xml|woff2?|ttf|otf|mp4|webm|mp3|m4a)$/i;

export const IMPORT_MAX = 60;

export type ImportedLink = { title: string; url: string; kind: "link" | "social" };

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** The source a host belongs to, if we import from it. */
export function sourceOf(host: string) {
  const h = bare(host);
  return IMPORT_SOURCES.find(
    (s) => h === s.host || ("subdomains" in s && s.subdomains && h.endsWith(`.${s.host}`)),
  );
}

/**
 * A pasted page address, normalised to https, or null when it isn't a profile on a supported
 * service. Carrd sites are whole subdomains; everywhere else the profile is in the path.
 */
export function parseImportUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw || raw.length > 300 || /\s/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  const source = sourceOf(url.hostname);
  if (!source) return null;
  const host = bare(url.hostname);
  const isSite = host !== source.host; // a Carrd subdomain
  if (!isSite && url.pathname.replace(/\/+$/, "").length < 2) return null;
  url.protocol = "https:";
  url.hash = "";
  return url.toString();
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
};

function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*|#39);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const text = (html: string) =>
  decode(html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function attr(attrs: string, name: string) {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? "") : null;
}

/** Absolute http(s), mailto or tel address, or null. */
function resolve(href: string, base: string) {
  const h = href.trim();
  if (!h || h.startsWith("#") || /^javascript:/i.test(h)) return null;
  try {
    const u = new URL(h, base);
    if (!["http:", "https:", "mailto:", "tel:"].includes(u.protocol)) return null;
    if (u.protocol.startsWith("http")) u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Objects in embedded page data that look like links: a URL with a title, or a social URL. */
function walk(node: unknown, out: { title: string; url: string }[], depth = 0, budget = { n: 0 }) {
  if (depth > 12 || ++budget.n > 20_000 || out.length > 200 || !node || typeof node !== "object") {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) walk(item, out, depth + 1, budget);
    return;
  }
  const o = node as Record<string, unknown>;
  const url = typeof o.url === "string" ? o.url : typeof o.href === "string" ? o.href : null;
  if (url && /^(https?:|mailto:|tel:)/i.test(url)) {
    const title = [o.title, o.label, o.text].find((v) => typeof v === "string" && v.trim());
    // Untitled entries only count when they point at a known platform (a social icon row).
    if (typeof title === "string" || platformOf(url).icon) {
      out.push({ title: typeof title === "string" ? title : "", url });
    }
  }
  for (const v of Object.values(o)) walk(v, out, depth + 1, budget);
}

/**
 * The links a link-in-bio page shows, from its anchors and from any page data embedded as JSON
 * (services that draw their links in the browser still ship them in the HTML). Links back to the
 * service itself (sign-up, report, privacy) are left out. Nothing here touches the network.
 */
export function extractLinks(html: string, pageUrl: string): ImportedLink[] {
  const pageHost = bare(new URL(pageUrl).hostname);
  const found: { title: string; url: string }[] = [];

  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const href = attr(m[1], "href");
    if (!href) continue;
    const label = text(m[2]) || attr(m[1], "aria-label") || attr(m[1], "title") || "";
    found.push({ title: label, url: href });
  }
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      walk(JSON.parse(m[1]), found);
    } catch {
      // Not JSON after all; the anchors are still there.
    }
  }

  const seen = new Set<string>();
  const links: ImportedLink[] = [];
  for (const f of found) {
    const url = resolve(decode(f.url), pageUrl);
    if (!url) continue;
    let host = "";
    if (url.startsWith("http")) {
      const u = new URL(url);
      host = bare(u.hostname);
      if (host === pageHost || isServiceHost(host) || NOISE_HOSTS.has(host)) continue;
      if (ASSET.test(u.pathname)) continue;
    }
    const key = url.replace(/\/+$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const platform = platformOf(url);
    const title = text(f.title).slice(0, LINK_TITLE_MAX).trim();
    const generic = !title || title.toLowerCase() === platform.name.toLowerCase();
    links.push({
      url,
      kind: platform.icon && generic ? "social" : "link",
      title: title || (platform.icon ? platform.name : host || url.replace(/^[a-z]+:/, "")),
    });
    if (links.length >= IMPORT_MAX) break;
  }
  return links;
}
