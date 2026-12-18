import type { ReportReason } from "@/lib/validation/report";

/**
 * Text rules for auto-moderation. Pure functions: no database, no network.
 *
 * A hit is either `block` (clear: the save or message is refused and the person is told why) or
 * `flag` (unsure: it goes through, and a report lands in the staff queue).
 */

export type Severity = "block" | "flag";
export type Hit = {
  /** Stable id of the rule that fired, e.g. `text.slur`. */
  id: string;
  rule: ReportReason;
  severity: Severity;
  /** What the person is told (blocks) or staff read (flags). */
  message: string;
  /** The part that matched, for staff. */
  match: string;
  /** The form field it was in, when known. */
  field?: string;
  /** 0 normal, 1 high, 2 urgent. */
  priority?: number;
};

const LEET: Record<string, string> = {
  "0": "o",
  "1": "i",
  "!": "i",
  "|": "i",
  "3": "e",
  "4": "a",
  "@": "a",
  "5": "s",
  $: "s",
  "7": "t",
  "8": "b",
  "9": "g",
  // Cyrillic and Greek letters that look Latin.
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
  і: "i",
  ј: "j",
  ԁ: "d",
  ο: "o",
  α: "a",
  ν: "v",
  ι: "i",
};

/** Lower case, accents and look-alike characters folded, digits read as letters. */
export function fold(text: string): string {
  return [
    ...text
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase(),
  ]
    .map((c) => LEET[c] ?? c)
    .join("");
}

/** Words, with runs of single letters ("n i g g") joined back together. */
export function tokens(text: string): string[] {
  const words = fold(text)
    .split(/[^a-z]+/)
    .filter(Boolean);
  const out = [...words];
  let run = "";
  for (const w of [...words, ""]) {
    if (w.length === 1) run += w;
    else {
      if (run.length >= 3) out.push(run);
      run = "";
    }
  }
  return out;
}

// Slurs are stored ROT13 so the list doesn't show up in searches of the code.
const rot13 = (s: string) =>
  s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97));

/** Slurs: refused everywhere. `inside`: also matched inside longer words. */
const SLURS: { t: string; inside?: boolean; not?: string[] }[] = [
  { t: "avttre", inside: true, not: ["snigger"] },
  { t: "avttn", inside: true },
  { t: "snttbg", inside: true },
  { t: "xvxr" },
  { t: "puvax" },
  { t: "tbbx" },
  { t: "jrgonpx", inside: true },
  { t: "ornare" },
  { t: "enturnq", inside: true },
  { t: "gbjryurnq", inside: true },
  { t: "tbyyvjbt" },
].map((s) => ({ ...s, t: rot13(s.t) }));

/** Words that are slurs in most uses but not all: a human looks. */
const MAYBE_SLURS = ["genaal", "ergneq", "pbba", "qlxr", "snt", "cnxv", "fcvp"].map(rot13);

/** Each letter may repeat ("niiigger"), and a plural is the same word. */
const wordPattern = (t: string) => [...t].map((c) => `${c}+`).join("") + "(?:s|z|es)?";
const SLUR_RES = SLURS.map((s) => ({
  ...s,
  whole: new RegExp(`^${wordPattern(s.t)}$`),
  part: new RegExp(wordPattern(s.t)),
}));
const MAYBE_RES = MAYBE_SLURS.map((t) => new RegExp(`^${wordPattern(t)}$`));

function findSlur(words: string[]): string | null {
  for (const w of words) {
    for (const s of SLUR_RES) {
      if (s.whole.test(w)) return w;
      if (s.inside && s.part.test(w) && !s.not?.some((ok) => w.includes(ok))) return w;
    }
  }
  return null;
}

/** Phrases, matched against folded text with single spaces. */
const PHRASES: {
  id: string;
  re: RegExp;
  rule: ReportReason;
  severity: Severity;
  message: string;
  priority?: number;
}[] = [
  {
    id: "text.self_harm",
    re: /\b(kys|kill (your ?self|urself|yo ?self)|go die|hang (your ?self|urself))\b/,
    rule: "harassment",
    severity: "block",
    message: "Telling someone to hurt or kill themselves isn't allowed on Refract.",
    priority: 1,
  },
  {
    id: "text.threat",
    re: /\b(i(?: ?am|'?m| will|'?ll| am going to| gonna) (kill|shoot|stab|murder|find) (you|u|ur family)|i know where (you|u) live)\b/,
    rule: "violence",
    severity: "flag",
    message: "Looks like a threat.",
    priority: 2,
  },
  {
    id: "text.scam",
    re: /\b(free (discord )?nitro|nitro (giveaway|for free)|free robux|robux (generator|giveaway)|free v ?bucks|steam (gift|wallet) (card )?(giveaway|for free)|claim your (reward|prize|nitro|gift)|(verify|connect|validate) your wallet|wallet (validation|verification)|seed phrase|recovery phrase|secret recovery|double your (btc|bitcoin|eth|crypto|money)|send (me )?your (password|login|2fa|code))\b/,
    rule: "phishing",
    severity: "flag",
    message: "Uses words common in scams.",
  },
  {
    id: "text.minor_sexual",
    re: /\b(cp|child porn|loli|underage|jailbait|preteen)\b.*\b(nudes?|pics|vids?|content|trade|sell|buy)\b|\b(nudes?|pics|vids?|content|trade|sell|buy)\b.*\b(cp|child porn|loli|underage|jailbait|preteen)\b/,
    rule: "child_safety",
    severity: "block",
    message: "This isn't allowed on Refract.",
    priority: 2,
  },
  {
    id: "text.sexual_solicit",
    re: /\b(send (me )?nudes|selling nudes|nudes for sale|onlyfans leaks?|sex ?chat|nsfw dms? open)\b/,
    rule: "sexual",
    severity: "flag",
    message: "May be sexual content.",
  },
];

/** Pretending to be the Refract team. Staff themselves may say it. */
const STAFF_CLAIM =
  /\b(refract (staff|support|admin|administrator|moderator|mod|team|official|security|trust (and )?safety)|official refract|refract(?:'s)? (staff|team) member)\b/;

export type TextContext = {
  /** The form field, for error messages. */
  field?: string;
  /** Staff may call themselves staff. */
  isStaff?: boolean;
};

/** Every rule that fires on `text`. */
export function checkText(text: string, ctx: TextContext = {}): Hit[] {
  if (!text.trim()) return [];
  const hits: Hit[] = [];
  const words = tokens(text);
  const slur = findSlur(words);
  if (slur)
    hits.push({
      id: "text.slur",
      rule: "harassment",
      severity: "block",
      message: "This contains a slur. Slurs aren't allowed anywhere on Refract.",
      match: slur,
      field: ctx.field,
    });
  else {
    const maybe = words.find((w) => MAYBE_RES.some((re) => re.test(w)));
    if (maybe)
      hits.push({
        id: "text.maybe_slur",
        rule: "harassment",
        severity: "flag",
        message: "Contains a word that is often used as a slur.",
        match: maybe,
        field: ctx.field,
      });
  }
  const flat = ` ${fold(text)
    .replace(/[^a-z' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  for (const p of PHRASES) {
    const m = flat.match(p.re);
    if (m)
      hits.push({
        id: p.id,
        rule: p.rule,
        severity: p.severity,
        message: p.message,
        match: m[0].trim(),
        field: ctx.field,
        priority: p.priority,
      });
  }
  if (!ctx.isStaff) {
    const m = flat.match(STAFF_CLAIM);
    if (m)
      hits.push({
        id: "text.staff_claim",
        rule: "impersonation",
        severity: "block",
        message: "Only the Refract team can call themselves Refract staff or support.",
        match: m[0].trim(),
        field: ctx.field,
      });
  }
  return hits;
}
