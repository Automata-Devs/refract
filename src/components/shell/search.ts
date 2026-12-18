/** One place the app's search can jump to: a screen, or a setting on it. */
export type SearchEntry = {
  title: string;
  /** Screen the setting lives on, shown beside the title ("Appearance"). */
  screen: string;
  href: string;
  /**
   * Visible text of the heading or field label to scroll to once the screen is open.
   * Leave out to land at the top of the screen.
   */
  find?: string;
  /** Other words people might type for it ("2fa", "authenticator"). */
  keywords?: string[];
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9@.+#]+/g, " ")
    .trim();

const words = (s: string) => norm(s).split(" ").filter(Boolean);

/**
 * Scores how well `entry` answers `query`: 0 means no match. Every word of the query has to
 * start a word of the title, screen or keywords; titles weigh more than keywords.
 */
export function score(entry: SearchEntry, query: string): number {
  const q = words(query);
  if (q.length === 0) return 0;
  const title = words(entry.title);
  const screen = words(entry.screen);
  const extra = (entry.keywords ?? []).flatMap(words);
  let total = 0;
  for (const w of q) {
    const inTitle = title.some((t) => t.startsWith(w));
    const inScreen = screen.some((t) => t.startsWith(w));
    const inExtra = extra.some((t) => t.startsWith(w));
    if (!inTitle && !inScreen && !inExtra) return 0;
    total += inTitle ? 3 : inExtra ? 2 : 1;
  }
  const whole = norm(query);
  const t = norm(entry.title);
  if (t === whole) total += 6;
  else if (t.startsWith(whole)) total += 3;
  // A bare screen ("Settings") ranks above the settings on it when the screen is what was typed.
  if (!entry.find && norm(entry.screen) === whole) total += 2;
  return total;
}

/** Entries matching `query`, best first; ties keep their listed order. */
export function search(entries: SearchEntry[], query: string, limit = 12): SearchEntry[] {
  return entries
    .map((entry, i) => ({ entry, i, s: score(entry, query) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.entry);
}
