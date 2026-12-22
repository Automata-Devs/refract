/**
 * The site's own pages that should show up in search engines, for sitemap.xml. Pages for signed-in
 * people are left out, and so are members' pages: search engines may still find those by a link.
 */
export const SEARCH_PAGES = [
  "/",
  "/about",
  "/pricing",
  "/badges",
  "/contact",
  "/rules",
  "/privacy",
  "/terms",
  "/cookies",
] as const;
