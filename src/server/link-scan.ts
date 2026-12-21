import "server-only";
import { and, asc, eq, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, block, modAction, profile, report, user } from "@/db/schema";
import { siteHost } from "@/config/site";
import { checkUrl, isOfficialHost } from "@/lib/automod/links";
import { checkPage, readPage } from "@/lib/automod/page";
import type { Hit } from "@/lib/automod/text";
import { isOwner } from "@/lib/roles";
import { recordFlags, safeBrowsing, threatList } from "./automod";
import { issueAction } from "./enforcement";

/*
 * The link scanner. Saving a link checks its address; this opens it. It follows the redirects,
 * checks every stop against the rules and the threat lists, and reads the page it ends on.
 *   - Dangerous: the link is disabled. The owner is told why (a note, no strike) and can appeal;
 *     staff see it in Decisions.
 *   - Doubtful: the link stays up and an "auto" report is filed for the AI moderator and staff.
 *   - Clean: marked checked.
 * It runs after a link is added or changed, about once a day for every link (sites change after
 * they've been checked), and when staff press "Scan now". An address staff cleared stays cleared.
 */

const MAX_HOPS = 5;
const MAX_BYTES = 200_000;
const RESCAN_HOURS = 24;
/** Links per scheduled run. Each takes a handful of requests, and a run may only make so many. */
const BATCH = 6;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
let testFetch: Fetch | null = null;
/** For tests: stands in for the internet. Without it, tests never open links. */
export function useFetchForTests(f: Fetch | null) {
  testFetch = f;
}
const enabled = () => !!testFetch || (process.env.KV_FS_FALLBACK !== "1" && !process.env.VITEST);

/** Only ordinary public web addresses are opened: no IPs, internal names, ports or logins. */
export function canOpen(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const u = new URL(raw);
  return (
    /^https?:$/.test(u.protocol) &&
    !u.port &&
    !u.username &&
    !u.password &&
    /^[a-z0-9.-]+\.[a-z][a-z0-9-]*$/.test(u.hostname) &&
    !/\.(local|localhost|internal|intranet|lan|home|arpa|test|invalid)$/.test(u.hostname)
  );
}

/** The start of a page's HTML; the rest is never downloaded. */
async function readSome(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return out;
}

export type Scan = { verdict: "bad" | "unsure" | "clean"; hits: Hit[]; chain: string[] };

/** Opens a link and judges where it leads. Changes nothing. */
export async function scanUrl(start: string): Promise<Scan> {
  const chain = [start];
  const pageHits: Hit[] = [];
  const get: Fetch = testFetch ?? ((u, init) => fetch(u, init));
  try {
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const url = chain.at(-1)!;
      const host = new URL(url).hostname;
      // Known sites and our own pages have nothing to find out; opening ours would loop.
      if (!canOpen(url) || isOfficialHost(host) || host === siteHost) break;
      const res = await get(url, {
        redirect: "manual",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; RefractLinkCheck/1.0)",
          Accept: "text/html,*/*;q=0.5",
        },
        signal: AbortSignal.timeout(6000),
      });
      let next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (next) await res.body?.cancel().catch(() => undefined);
      else {
        const type = res.headers.get("content-type") ?? "";
        if (type.includes("html")) {
          const page = readPage(await readSome(res));
          next = page.refresh;
          if (!next) pageHits.push(...checkPage(host, page));
        } else {
          await res.body?.cancel().catch(() => undefined);
          if (/x-msdownload|x-msdos-program|x-msi|vnd\.android\.package-archive/.test(type))
            pageHits.push({
              id: "link.download",
              rule: "malware",
              severity: "flag",
              message: "Leads straight to a program download.",
              match: url,
            });
        }
      }
      if (!next || !URL.canParse(next, url)) break;
      const target = new URL(next, url).href;
      if (chain.includes(target)) break;
      chain.push(target);
    }
  } catch {
    // Down, slow or refusing us: that's not a sign of harm. The addresses are still checked.
  }

  const pairs = chain.map((u): [string, string] => [u, "url"]);
  const [rules, listed, threats] = await Promise.all([
    chain.flatMap((u) => checkUrl(u, "url")),
    safeBrowsing(pairs),
    threatList(pairs),
  ]);
  const hits = [...rules, ...listed, ...threats, ...pageHits].filter(
    // Where a shortener goes is known now, so it isn't hiding anything any more.
    (h) => h.id !== "link.shortener" || chain.length === 1,
  );
  const verdict = hits.some((h) => h.severity === "block")
    ? "bad"
    : hits.length
      ? "unsure"
      : "clean";
  return { verdict, hits, chain };
}

/** Whether staff looked at this exact address on this link and let it stay. */
async function staffCleared(blockId: string, url: string) {
  const [[log], [reversed]] = await db().batch([
    db()
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "admin.clear_link"),
          eq(auditLog.targetId, blockId),
          sql`${auditLog.metadata}->>'url' = ${url}`,
        ),
      )
      .limit(1),
    db()
      .select({ id: modAction.id })
      .from(modAction)
      .where(
        and(
          isNotNull(modAction.reversedAt),
          sql`${modAction.content}->>'blockId' = ${blockId}`,
          sql`${modAction.evidence} @> ${JSON.stringify([{ url }])}::jsonb`,
        ),
      )
      .limit(1),
  ]);
  return !!log || !!reversed;
}

/** Leaves out findings already looked at and dismissed, so a daily scan doesn't repeat them. */
async function notDismissed(blockId: string, flags: Hit[]) {
  const seen = await db()
    .select({ rule: report.autoRule, evidence: report.evidence })
    .from(report)
    .where(
      and(eq(report.blockId, blockId), eq(report.source, "auto"), eq(report.status, "dismissed")),
    );
  return flags.filter(
    (f) => !seen.some((s) => s.rule === f.id && s.evidence === f.match.slice(0, 2000)),
  );
}

export type ScanResult = "disabled" | "queued" | "clean" | "cleared" | "skipped";

/** What "Scan now" tells staff. */
export const SCAN_RESULT: Record<ScanResult, string> = {
  disabled: "Dangerous. The link is disabled and its owner has been told.",
  queued: "Not sure about this one. It's in Reports for a closer look.",
  clean: "Nothing wrong found.",
  cleared: "Staff cleared this address before, so it stays up.",
  skipped: "This link can't be scanned right now.",
};

/** Scans one link on a page and acts on what it finds. */
export async function scanBlock(blockId: string): Promise<ScanResult> {
  if (!enabled()) return "skipped";
  const [b] = await db()
    .select({
      url: block.url,
      title: block.title,
      safety: block.safety,
      profileId: block.profileId,
      slug: profile.slug,
      userId: profile.userId,
      role: user.role,
    })
    .from(block)
    .innerJoin(profile, eq(profile.id, block.profileId))
    .innerJoin(user, eq(user.id, profile.userId))
    .where(eq(block.id, blockId));
  if (!b?.url || b.safety === "flagged") return "skipped";
  const url = b.url;

  /** Saves the outcome, unless the link was edited or disabled while we were looking. */
  const mark = async (safety: "safe" | "unchecked" | "flagged") =>
    (
      await db()
        .update(block)
        // Not an edit by the owner, so "updated" stays as it was.
        .set({ safety, safetyCheckedAt: new Date(), updatedAt: sql`${block.updatedAt}` })
        .where(and(eq(block.id, blockId), eq(block.url, url), ne(block.safety, "flagged")))
        .returning({ id: block.id })
    ).length > 0;

  if (!/^https?:/i.test(url)) return (await mark("safe")) ? "clean" : "skipped";
  const scan = await scanUrl(url);
  if (scan.verdict === "clean") return (await mark("safe")) ? "clean" : "skipped";
  if (await staffCleared(blockId, url)) return (await mark("safe")) ? "cleared" : "skipped";

  const worst = scan.hits.find((h) => h.severity === "block");
  const end = scan.chain.at(-1)!;
  const subject = { userId: b.userId, profileId: b.profileId, blockId };
  // Doubtful, or the owner's own link: their account can't be actioned, so a person decides.
  if (!worst || isOwner(b.role)) {
    const flags = await notDismissed(
      blockId,
      scan.hits.map((h) => ({
        ...h,
        priority: worst ? 1 : h.priority,
        match: end === url ? h.match : `${h.match}\nThe link ends at ${end}`.slice(0, 1000),
      })),
    );
    if (!flags.length) return (await mark("safe")) ? "cleared" : "skipped";
    if (!(await mark("unchecked"))) return "skipped";
    await recordFlags(subject, flags);
    return "queued";
  }

  if (!(await mark("flagged"))) return "skipped";
  await issueAction({
    userId: b.userId,
    action: "note",
    rule: worst.rule,
    source: "auto",
    notice: true,
    reason: `Our automatic check found that a link on your page isn't safe, so we switched it off: ${worst.message} The rest of your page works as normal. A member of staff reviews every automatic decision, and you can appeal if you think it's wrong.`,
    evidence: [
      { label: "Link", text: b.title || undefined, url },
      ...(end === url ? [] : [{ label: "Where it leads", text: end }]),
      { label: "Page", text: `/${b.slug}` },
    ],
    content: { profileId: b.profileId, blockId, linkDisabled: true },
  });
  return "disabled";
}

/** Scans links one after another. Does nothing where scanning is off (tests, local runs). */
export async function scanAll(ids: string[]) {
  const done: Partial<Record<ScanResult, number>> = {};
  for (const id of ids) {
    const result = await scanBlock(id).catch((e): ScanResult => {
      console.error("link scan", e);
      return "skipped";
    });
    done[result] = (done[result] ?? 0) + 1;
  }
  return done;
}

/** The scheduled run: links never scanned first, then the ones scanned longest ago. */
export async function scanDue(limit = BATCH) {
  const due = await db()
    .select({ id: block.id })
    .from(block)
    .where(
      and(
        isNotNull(block.url),
        ne(block.safety, "flagged"),
        or(
          isNull(block.safetyCheckedAt),
          lt(block.safetyCheckedAt, new Date(Date.now() - RESCAN_HOURS * 3_600_000)),
        ),
      ),
    )
    .orderBy(sql`${block.safetyCheckedAt} asc nulls first`, asc(block.createdAt))
    .limit(limit);
  return scanAll(due.map((b) => b.id));
}
