import { domainToUnicode } from "node:url";
import { fold, type Hit } from "./text";

/**
 * Link rules for auto-moderation. Pure: Google Safe Browsing is checked separately on the server
 * (server/automod.ts), because it needs the network and a key.
 */

/** Real domains of brands that scammers copy. A lookalike of any of these is refused. */
const BRANDS: Record<string, string[]> = {
  discord: [
    "discord.com",
    "discord.gg",
    "discord.gift",
    "discord.new",
    "discordapp.com",
    "discordapp.net",
    "discord.media",
    "discordstatus.com",
    "discord.dev",
  ],
  steamcommunity: ["steamcommunity.com"],
  steampowered: ["steampowered.com"],
  paypal: ["paypal.com", "paypal.me"],
  roblox: ["roblox.com"],
  epicgames: ["epicgames.com"],
  instagram: ["instagram.com"],
  facebook: ["facebook.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
  twitch: ["twitch.tv"],
  twitter: ["twitter.com"],
  coinbase: ["coinbase.com"],
  binance: ["binance.com"],
  metamask: ["metamask.io"],
  github: ["github.com", "github.io"],
  spotify: ["spotify.com"],
  netflix: ["netflix.com"],
  amazon: ["amazon.com", "amazon.co.uk", "amazon.de", "amazon.nl", "amazon.fr"],
  google: ["google.com", "google.nl", "google.de", "google.co.uk"],
  microsoft: ["microsoft.com"],
  apple: ["apple.com"],
  onlyfans: ["onlyfans.com"],
  refract: ["refractbio.cc", "www.refractbio.cc", "refract.owengjaltema2.workers.dev"],
};

const OFFICIAL = new Set(Object.values(BRANDS).flat());

export const BRAND_NAMES = Object.keys(BRANDS);

/** A brand's own site or a subdomain of it. */
export const isOfficialHost = (host: string) =>
  OFFICIAL.has(host) || [...OFFICIAL].some((d) => host.endsWith(`.${d}`));

/** google.fr and amazon.it are real; free endings anyone can register aren't trusted. */
const isCountrySite = (domain: string) =>
  /^(google|amazon)\.(?!(?:tk|ml|ga|cf|gq|cc)$)[a-z]{2}$/.test(domain);

/** Words that turn "brand-something.com" from a fan site into an obvious scam. */
const SCAM_WORDS =
  /(gift|nitro|free|promo|claim|airdrop|verify|verif|login|signin|secure|support|giveaway|drop|reward|bonus|wallet|auth|account|security|trade|skins?)/;

const SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "cutt.ly",
  "is.gd",
  "rb.gy",
  "shorturl.at",
  "goo.su",
  "ow.ly",
  "s.id",
  "t.ly",
  "v.gd",
  "shorte.st",
  "adf.ly",
  "tiny.cc",
  "rebrand.ly",
  "bl.ink",
  "short.io",
  "lnkd.in",
  "qrco.de",
  "u.to",
  "clck.ru",
  "t.co",
  "iplogger.org",
  "grabify.link",
  "2no.co",
  "yip.su",
]);

/** IP loggers: a link that records who clicks it. Refused. */
const IP_LOGGERS = new Set([
  "iplogger.org",
  "iplogger.com",
  "grabify.link",
  "2no.co",
  "yip.su",
  "blasze.tk",
  "ps3cfw.com",
]);

const RISKY_FILES = /\.(exe|scr|bat|cmd|msi|vbs|jar|apk|dll|ps1|hta|lnk|com|pif)$/i;

/** Second-level public suffixes, so "evil.co.uk" is read as "evil", not "co". */
const TWO_LEVEL = new Set([
  "co.uk",
  "org.uk",
  "com.au",
  "co.jp",
  "com.br",
  "co.nz",
  "com.tr",
  "co.in",
  "com.mx",
  "co.za",
]);

/** "login.discord.com" → { domain: "discord.com", label: "discord" } */
export function registrable(host: string) {
  const parts = host.toLowerCase().replace(/\.$/, "").split(".");
  const n = TWO_LEVEL.has(parts.slice(-2).join(".")) ? 3 : 2;
  const domain = parts.slice(-n).join(".");
  return { domain, label: parts[parts.length - n] ?? "" };
}

/** Folds characters people swap to fake a name: rn→m, vv→w, cl→d, 1/l/i→l, 0→o. */
export function skeleton(s: string) {
  return fold(s)
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/cl/g, "d")
    .replace(/[il1|]/g, "l")
    .replace(/0/g, "o")
    .replace(/[^a-z]/g, "");
}

/** Levenshtein distance, stopping early past `max`. */
function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[b.length]!;
}

/** Real words one letter away from a brand. */
const COMMON_WORDS = new Set(["finance", "twitchy", "googly", "apples", "applet", "github"]);

const isIp = (host: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[");

/** Every rule that fires on one URL. `field` names the form field for error messages. */
export function checkUrl(raw: string, field?: string): Hit[] {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return [];
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return [];
  const host = url.hostname.toLowerCase();
  const hit = (h: Omit<Hit, "match" | "field">): Hit[] => [{ ...h, match: raw, field }];

  if (isOfficialHost(host) || isCountrySite(registrable(host).domain)) return [];
  if (IP_LOGGERS.has(registrable(host).domain))
    return hit({
      id: "link.ip_logger",
      rule: "malware",
      severity: "block",
      message: "Links that record visitors' IP addresses aren't allowed.",
    });

  // "discord.com.verify-login.ru": a real name used as a subdomain of something else.
  const official = [...OFFICIAL].find((d) => host.startsWith(`${d}.`) || host.includes(`.${d}.`));
  if (official)
    return hit({
      id: "link.subdomain_trick",
      rule: "phishing",
      severity: "block",
      message: `This link pretends to be ${official} but goes somewhere else.`,
    });

  // International names are compared by what they look like.
  const unicodeHost = host.includes("xn--") ? domainToUnicode(host) || host : host;
  const { domain, label } = registrable(unicodeHost);
  const shape = skeleton(label);
  for (const [brand, domains] of Object.entries(BRANDS)) {
    if (domains.includes(domain)) return [];
    const brandShape = skeleton(brand);
    const lookalike =
      !COMMON_WORDS.has(label) &&
      (shape === brandShape || (brand.length >= 6 && distance(shape, brandShape, 1) === 1));
    if (lookalike)
      return hit({
        id: "link.lookalike",
        rule: "phishing",
        severity: "block",
        message: `This link looks like ${domains[0]} but isn't. Links that copy another site's name aren't allowed.`,
      });
    // "discord-nitro.com", "freediscordgift.net": the name plus scam words.
    const parts = label.split("-").map(skeleton);
    const exact = parts.includes(brandShape);
    const glued =
      brand.length >= 6 &&
      parts.some((p) => p !== brandShape && (p.startsWith(brandShape) || p.endsWith(brandShape)));
    if (exact || glued) {
      // Scam words are read from the plain text: the skeleton turns "nitro" into "nltro".
      const others = fold(label)
        .replace(/[^a-z]/g, "")
        .replace(brand, "");
      if (SCAM_WORDS.test(others))
        return hit({
          id: "link.brand_scam",
          rule: "phishing",
          severity: "block",
          message: `This link uses the ${brand} name the way scam sites do.`,
        });
      if (exact)
        return hit({
          id: "link.brand_name",
          rule: "impersonation",
          severity: "flag",
          message: `Uses the ${brand} name on another domain.`,
        });
    }
  }

  const hits: Hit[] = [];
  if (isIp(host))
    hits.push(
      ...hit({
        id: "link.ip",
        rule: "phishing",
        severity: "flag",
        message: "Links to a bare IP address.",
      }),
    );
  if (SHORTENERS.has(registrable(host).domain))
    hits.push(
      ...hit({
        id: "link.shortener",
        rule: "spam",
        severity: "flag",
        message: "A link shortener hides where it goes.",
      }),
    );
  if (RISKY_FILES.test(url.pathname))
    hits.push(
      ...hit({
        id: "link.download",
        rule: "malware",
        severity: "flag",
        message: "Links straight to a program download.",
      }),
    );
  if (/\.(zip|mov)$/.test(host))
    hits.push(
      ...hit({
        id: "link.file_tld",
        rule: "phishing",
        severity: "flag",
        message: "Domain looks like a file name.",
      }),
    );
  return hits;
}

/** URLs in free text (bios, messages). */
export function urlsIn(text: string): string[] {
  const found = text.match(/\bhttps?:\/\/[^\s<>"')\]]+/gi) ?? [];
  // Bare domains like "discord-gift.com/abc" are links too, in a message.
  const bare = (text.match(/\b[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/[^\s<>"')\]]*)?/gi) ?? [])
    .filter((d) => !found.some((f) => f.includes(d)) && !d.includes("@"))
    .map((d) => `https://${d}`);
  return [...new Set([...found, ...bare])].slice(0, 20);
}
