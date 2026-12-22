import { SEARCH_PAGES } from "@/config/search";

/**
 * Pages a mistyped address may be pointed to. Only the site's own: suggesting members would tell
 * people which private or hidden pages exist. The admin console stays out for the same reason.
 */
export const KNOWN_PAGES: readonly string[] = [
  ...SEARCH_PAGES.filter((path) => path !== "/"),
  "/login",
  "/signup",
  "/forgot-password",
  "/dashboard",
  "/dashboard/profile",
  "/dashboard/links",
  "/dashboard/appearance",
  "/dashboard/badges",
  "/dashboard/share",
  "/dashboard/messages",
  "/dashboard/analytics",
  "/dashboard/pages",
  "/dashboard/apply",
  "/dashboard/billing",
  "/dashboard/settings",
];

/** Other words people try for the same page. */
const ALIASES: Record<string, string> = {
  price: "/pricing",
  prices: "/pricing",
  plans: "/pricing",
  prism: "/pricing",
  premium: "/pricing",
  signin: "/login",
  register: "/signup",
  join: "/signup",
  waitlist: "/signup",
  support: "/contact",
  help: "/contact",
  tos: "/terms",
  guidelines: "/rules",
  settings: "/dashboard/settings",
  billing: "/dashboard/billing",
};

/** Letters added, dropped, changed or swapped with their neighbour to get from one to the other. */
export function typos(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** How far one part of an address is from the real one, or null when it's a different word. */
function distance(typed: string, real: string): number | null {
  if (Math.abs(typed.length - real.length) <= 2) {
    const n = typos(typed, real);
    // One slip in a short word is a typo; two make it another word (or somebody's name).
    if (n <= (real.length >= 7 ? 2 : 1)) return n;
  }
  // Cut off: /pric, /dash
  return typed.length >= 4 && real.startsWith(typed) ? 3 : null;
}

/** The page somebody probably wanted when they opened an address that doesn't exist. */
export function didYouMean(pathname: string): string | null {
  // Longer than any real address: nothing to compare, and it keeps the work small.
  if (pathname.length > 60) return null;
  const path = pathname
    .toLowerCase()
    .replace(/\/{2,}/g, "/")
    .replace(/\/$/, "")
    .replace(/\.(html?|php)$/, "");
  if (KNOWN_PAGES.includes(path)) return path === pathname ? null : path;
  const parts = path.split("/").slice(1);
  if (parts.length === 1 && Object.hasOwn(ALIASES, parts[0])) return ALIASES[parts[0]];

  let best: { page: string; n: number } | null = null;
  for (const page of KNOWN_PAGES) {
    const real = page.split("/").slice(1);
    if (real.length !== parts.length) continue;
    const each = real.map((word, i) => distance(parts[i], word));
    if (each.includes(null)) continue;
    const n = each.reduce<number>((sum, x) => sum + (x ?? 0), 0);
    if (!best || n < best.n) best = { page, n };
  }
  return best?.page ?? null;
}
