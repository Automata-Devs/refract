import { BRAND_NAMES, isOfficialHost } from "./links";
import type { Hit } from "./text";

/**
 * What a link's page says about itself, for the link scanner (server/link-scan.ts). Pure. The page
 * is untrusted: it's only searched with patterns, and only a short piece of its title is kept.
 */

export type PageFacts = {
  title: string;
  siteName: string;
  description: string;
  hasPassword: boolean;
  /** Where a <meta http-equiv="refresh"> sends the visitor. */
  refresh: string | null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const tidy = (s: string) =>
  s
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ENTITIES[e]!)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : "";
};

export function readPage(html: string): PageFacts {
  const metas = html.match(/<meta\b[^>]{0,2000}>/gi) ?? [];
  const meta = (key: string) => {
    const tag = metas.find((t) =>
      [attr(t, "property"), attr(t, "name")].some((v) => v.toLowerCase() === key),
    );
    return tag ? tidy(attr(tag, "content")) : "";
  };
  const refreshTag = metas.find((t) => attr(t, "http-equiv").toLowerCase() === "refresh");
  const refresh = refreshTag
    ? tidy(attr(refreshTag, "content")).match(/^\s*(\d+)\s*[;,]\s*url\s*=\s*['"]?([^'"]+)/i)
    : null;
  return {
    title: tidy(html.match(/<title[^>]*>([^<]{0,500})/i)?.[1] ?? ""),
    siteName: meta("og:site_name"),
    description: meta("description") || meta("og:description"),
    hasPassword: (html.match(/<input\b[^>]{0,2000}>/gi) ?? []).some(
      (t) => attr(t, "type").toLowerCase() === "password",
    ),
    // A page that reloads itself every few minutes isn't a redirect.
    refresh: refresh && Number(refresh[1]) <= 10 ? refresh[2]!.trim() : null,
  };
}

const HARM = /\b(ip[ -]?(logger|grabber)|token[ -]?(logger|grabber)|jump ?scare|prank link)\b/i;

/** Signs that a page isn't what it says. All are for a person (or the AI moderator) to judge. */
export function checkPage(host: string, page: PageFacts): Hit[] {
  if (isOfficialHost(host)) return [];
  const match = `${host}: "${page.title.slice(0, 120)}"`;
  const words = page.title.toLowerCase();
  const brand = BRAND_NAMES.find((b) => new RegExp(`\\b${b}\\b`).test(words));
  if (brand && page.hasPassword)
    return [
      {
        id: "link.page_login",
        rule: "phishing",
        severity: "flag",
        priority: 1,
        message: `The page asks for a password and calls itself ${brand}, but isn't on ${brand}'s site.`,
        match,
      },
    ];
  const claims = BRAND_NAMES.find((b) => page.siteName.toLowerCase() === b);
  if (claims)
    return [
      {
        id: "link.page_brand",
        rule: "impersonation",
        severity: "flag",
        message: `The page says it is ${claims}, but isn't on ${claims}'s site.`,
        match,
      },
    ];
  if (HARM.test(page.title) || HARM.test(page.description))
    return [
      {
        id: "link.page_harm",
        rule: "malware",
        severity: "flag",
        message: "The page describes itself as a prank, IP logger or token grabber.",
        match,
      },
    ];
  return [];
}
