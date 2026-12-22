import { discordBannerScript } from "./discord-banner";
import { EMBED_FRAME_HOSTS } from "./embed-hosts";

/**
 * The Content-Security-Policy. Inline scripts only run when we wrote them:
 *
 * - Pages rendered per request get a fresh nonce (src/proxy.ts), which Next.js puts on its scripts.
 * - Pages built ahead of time are cached, so they can't hold a nonce. The worker lists the hashes
 *   of what's in them instead (worker/csp.ts). Nothing a visitor typed is ever in those pages.
 *
 * Nothing third-party runs, loads or connects except the click-to-load embed hosts and
 * Cloudflare's bot check (Turnstile), which only sign-up pages load. It's allowed everywhere because
 * moving to sign-up inside the app keeps the first page's policy.
 */

const TURNSTILE = "https://challenges.cloudflare.com";

/** The live chat socket is same-origin; older Safari doesn't count wss: as 'self', so name it. */
function wsOrigin(appUrl: string | undefined) {
  const app = URL.parse(appUrl ?? "");
  return app ? ` ${app.protocol === "https:" ? "wss:" : "ws:"}//${app.host}` : "";
}

type Allowed = {
  /** Extra script-src sources, like 'nonce-…' or 'sha256-…'. */
  scripts?: string[];
  /** Extra sources for style sheets in the page. */
  styles?: string[];
  /** Sources for style="" attributes, when they differ from `styles`. */
  styleAttributes?: string[];
};

export function policy(
  { scripts = [], styles = [], styleAttributes }: Allowed,
  appUrl = process.env.NEXT_PUBLIC_APP_URL,
) {
  return [
    "default-src 'self'",
    ["script-src 'self'", TURNSTILE, ...scripts].join(" "),
    ["style-src 'self'", ...styles].join(" "),
    ...(styleAttributes ? [["style-src-attr", ...styleAttributes].join(" ")] : []),
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${wsOrigin(appUrl)}`,
    `frame-src ${TURNSTILE} ${EMBED_FRAME_HOSTS.join(" ")}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // No upgrade-insecure-requests: HSTS already forces https in production, and Firefox and Safari
    // would apply it to http://localhost too, breaking local and CI runs.
  ].join("; ");
}

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
}

let bannerHash: string | undefined;

/**
 * For a page rendered on request. Themes put people's own colours and sizes in style attributes,
 * which can't carry a nonce, so those stay allowed. They can't run code.
 */
export async function noncePolicy(nonce: string) {
  // The one inline script of our own (layout.tsx). Giving it the nonce would make every page dynamic.
  bannerHash ??= await sha256(discordBannerScript);
  return policy({
    scripts: [`'nonce-${nonce}'`, bannerHash],
    styles: [`'nonce-${nonce}'`],
    styleAttributes: ["'unsafe-inline'"],
  });
}

/** For `next dev`, whose tools add their own inline code and use eval. */
export const devPolicy = () =>
  policy({ scripts: ["'unsafe-inline'", "'unsafe-eval'"], styles: ["'unsafe-inline'"] });

/**
 * Pages built ahead of time. A plain `next start` (tests, other hosts) has nothing to hash them, so
 * they fall back to allowing inline code there; the deployed worker always replaces it.
 */
const PREBUILT = new Set([
  "/",
  "/about",
  "/badges",
  "/cookies",
  "/design",
  "/design/looks",
  "/forgot-password",
  "/pricing",
  "/privacy",
  "/reset-password",
  "/rules",
  "/terms",
  "/verify-email",
]);

export const isPrebuilt = (path: string) => PREBUILT.has(path);
export const prebuiltFallback = () =>
  policy({ scripts: ["'unsafe-inline'"], styles: ["'unsafe-inline'"] });

const ENTITIES: Record<string, string> = {
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};

/** The policy for one prebuilt page: exactly the inline scripts and styles in its HTML. */
export async function hashPolicy(html: string, appUrl?: string) {
  const scripts = new Set<string>();
  const styles = new Set<string>();
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g))
    if (!/\ssrc=/.test(attributes) && !/\stype="application\//.test(attributes)) scripts.add(code);
  for (const [, code] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) styles.add(code);
  // Tags only: text and scripts can mention style="…" too.
  const markup = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, "");
  let attributes = false;
  for (const [tag] of markup.matchAll(/<[a-zA-Z](?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    const value = tag.match(/\sstyle="([^"]*)"/)?.[1];
    if (!value) continue;
    attributes = true;
    styles.add(value.replace(/&(?:quot|#x27|#39|lt|gt|amp);/g, (e) => ENTITIES[e]));
  }
  return policy(
    {
      scripts: await Promise.all([...scripts].map(sha256)),
      styles: [
        ...(attributes ? ["'unsafe-hashes'"] : []),
        ...(await Promise.all([...styles].map(sha256))),
      ],
    },
    appUrl,
  );
}
