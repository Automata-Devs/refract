import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, report } from "@/db/schema";
import { checkUrl, isOfficialHost, urlsIn } from "@/lib/automod/links";
import { readGuard } from "@/lib/automod/guard";
import {
  IMAGE_MODEL,
  imageMessages,
  readImageVerdict,
  toBase64,
  type ImageVerdict,
} from "@/lib/automod/image";

export { readImageVerdict, type ImageVerdict };
import { checkText, type Hit } from "@/lib/automod/text";
import { env } from "@/lib/env";
import { isStaff } from "@/lib/roles";
import type { ReportReason } from "@/lib/validation/report";
import { after } from "next/server";
import { kv } from "./kv";
import { EnforcementError } from "./enforcement";
import { applyFix } from "./fixes";
import { FIXES, type FixAction } from "@/lib/moderation";

/** Runs after the response is sent where Next allows it, otherwise straight away. */
export function later(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

/*
 * Auto-moderation. Every save of user content passes through `screen`:
 *   - a clear break of the rules (`block`) is refused, and the person is told which rule;
 *   - anything unsure (`flag`) is saved, and a report goes into the staff queue marked "auto".
 * Rules live in lib/automod. On top of them, when configured: Google Safe Browsing for links,
 * and Workers AI (Llama Guard for text, a vision model for images), whose findings are always
 * flags for a person to check, except images it is sure about.
 */

export type Subject = {
  userId: string;
  profileId?: string | null;
  blockId?: string | null;
  messageId?: number | null;
  mediaKey?: string | null;
};

export type Screened = { block: Hit | null; flags: Hit[] };

/** Keys whose values are addresses, not prose. */
const URL_KEYS = /^(url|href|link|website|src)$/i;
/** Keys that are settings, colours or ids: not checked. */
const SKIP_KEYS = /(id|key|color|colour|theme|font|icon|style|layout|effect|code|hash|password)$/i;

function collect(
  value: unknown,
  field: string,
  out: { field: string; text: string; url: boolean }[],
) {
  if (typeof value === "string") {
    if (value.trim())
      out.push({ field, text: value, url: URL_KEYS.test(field) || /^https?:\/\//i.test(value) });
  } else if (Array.isArray(value)) value.forEach((v) => collect(v, field, out));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) if (!SKIP_KEYS.test(k)) collect(v, k, out);
}

/** All strings in a form's parsed data, with the top-level field each came from. */
export function stringsIn(data: unknown) {
  const out: { field: string; text: string; url: boolean }[] = [];
  if (data && typeof data === "object" && !Array.isArray(data))
    for (const [k, v] of Object.entries(data)) {
      if (SKIP_KEYS.test(k)) continue;
      const inner: typeof out = [];
      collect(v, k, inner);
      out.push(...inner.map((i) => ({ ...i, field: k })));
    }
  else collect(data, "text", out);
  return out;
}

/** Checks text and links with the rules and Safe Browsing. Doesn't record anything. */
export async function check(data: unknown, opts: { role?: string | null } = {}): Promise<Screened> {
  const hits: Hit[] = [];
  const urls = new Map<string, string>();
  for (const s of stringsIn(data)) {
    if (s.url) urls.set(s.text, s.field);
    else {
      hits.push(...checkText(s.text, { field: s.field, isStaff: isStaff(opts.role) }));
      for (const u of urlsIn(s.text)) urls.set(u, s.field);
    }
  }
  for (const [u, field] of urls) hits.push(...checkUrl(u, field));
  const listed = await Promise.all([
    safeBrowsing([...urls.entries()]),
    threatList([...urls.entries()]),
  ]);
  hits.push(...listed.flat());
  return {
    block: hits.find((h) => h.severity === "block") ?? null,
    flags: hits.filter((h) => h.severity === "flag"),
  };
}

// ---------------------------------------------------------------------------------------------
// Google Safe Browsing (Lookup API v4). Off without SAFE_BROWSING_API_KEY. Answers are cached.

async function sha(s: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function safeBrowsing(urls: [string, string][]): Promise<Hit[]> {
  const key = env().SAFE_BROWSING_API_KEY;
  if (!key || !urls.length) return [];
  const cache = await kv("CACHE").catch(() => null);
  const unknown: [string, string][] = [];
  const hits: Hit[] = [];
  for (const [u, field] of urls) {
    const seen = await cache?.get(`sb:${await sha(u)}`, "text");
    if (seen === "bad") hits.push(sbHit(u, field));
    else if (seen !== "ok") unknown.push([u, field]);
  }
  if (!unknown.length) return hits;
  try {
    const res = await fetch(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "refract", clientVersion: "1" },
          threatInfo: {
            threatTypes: [
              "MALWARE",
              "SOCIAL_ENGINEERING",
              "UNWANTED_SOFTWARE",
              "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: unknown.map(([url]) => ({ url })),
          },
        }),
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!res.ok) return hits;
    const body = (await res.json()) as { matches?: { threat?: { url?: string } }[] };
    const bad = new Set((body.matches ?? []).map((m) => m.threat?.url));
    for (const [u, field] of unknown) {
      if (bad.has(u)) hits.push(sbHit(u, field));
      await cache?.put(`sb:${await sha(u)}`, bad.has(u) ? "bad" : "ok", {
        expirationTtl: 6 * 3600,
      });
    }
  } catch {
    // Google unreachable: the rules above still ran. Don't hold up the save.
  }
  return hits;
}

const sbHit = (u: string, field: string): Hit => ({
  id: "link.safe_browsing",
  rule: "malware",
  severity: "block",
  message: "Google Safe Browsing lists this link as dangerous (phishing or malware).",
  match: u,
  field,
});

// ---------------------------------------------------------------------------------------------
// Cloudflare's threat list, through its public malware-blocking DNS (1.1.1.2). Free, no key: a
// domain on the list answers 0.0.0.0 with "Censored". Only the domain is sent. Answers are cached.

/** Tests and local runs make no outside requests. */
const offline = () => process.env.KV_FS_FALLBACK === "1" || !!process.env.VITEST;

/** Whether an answer from the filtering DNS means "on the threat list". */
export function isListed(answer: unknown): boolean {
  const a = answer as { Answer?: { data?: string }[]; Comment?: string[] | string } | null;
  return (
    /EDE\(16\)/.test([a?.Comment ?? []].flat().join(" ")) &&
    !!a?.Answer?.some((r) => r.data === "0.0.0.0")
  );
}

async function hostListed(host: string): Promise<boolean> {
  const cache = await kv("CACHE").catch(() => null);
  const key = `td:${host}`;
  const seen = await cache?.get(key, "text").catch(() => null);
  if (seen) return seen === "bad";
  const res = await fetch(
    `https://security.cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`,
    { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(2000) },
  );
  if (!res.ok) return false;
  const bad = isListed(await res.json());
  await cache?.put(key, bad ? "bad" : "ok", { expirationTtl: 6 * 3600 }).catch(() => undefined);
  return bad;
}

export async function threatList(urls: [string, string][]): Promise<Hit[]> {
  if (offline()) return [];
  const hosts = new Map<string, [string, string]>();
  for (const [u, field] of urls) {
    if (!URL.canParse(u)) continue;
    const { hostname, protocol } = new URL(u);
    if (/^https?:$/.test(protocol) && hostname.includes(".") && !isOfficialHost(hostname))
      hosts.set(hostname, [u, field]);
  }
  const found = await Promise.all(
    [...hosts].slice(0, 10).map(async ([host, [match, field]]): Promise<Hit | null> => {
      // If the list can't be reached the other checks still count. Don't hold up the save.
      if (!(await hostListed(host).catch(() => false))) return null;
      return {
        id: "link.threat_list",
        rule: "phishing",
        severity: "block",
        message: `${host} is on Cloudflare's list of phishing and malware sites.`,
        match,
        field,
      };
    }),
  );
  return found.filter((h) => h !== null);
}

// ---------------------------------------------------------------------------------------------
// Recording

/** Files an "auto" report for each flag, once per subject and rule while it's open. */
export async function recordFlags(subject: Subject, flags: Hit[]) {
  for (const f of flags) {
    const sameSubject = and(
      eq(report.source, "auto"),
      eq(report.autoRule, f.id),
      eq(report.status, "open"),
      subject.messageId
        ? eq(report.messageId, subject.messageId)
        : subject.blockId
          ? eq(report.blockId, subject.blockId)
          : subject.mediaKey
            ? eq(report.mediaKey, subject.mediaKey)
            : subject.profileId
              ? eq(report.profileId, subject.profileId)
              : eq(report.subjectUserId, subject.userId),
    );
    const [open] = await db().select({ id: report.id }).from(report).where(sameSubject).limit(1);
    if (open) continue;
    const [created] = await db()
      .insert(report)
      .values({
        source: "auto",
        autoRule: f.id,
        reason: f.rule,
        details: `Auto-mod: ${f.message}${f.field ? ` (in ${f.field})` : ""}`,
        evidence: f.match.slice(0, 2000),
        profileId: subject.profileId ?? null,
        blockId: subject.blockId ?? null,
        messageId: subject.messageId ?? null,
        mediaKey: subject.mediaKey ?? null,
        subjectUserId: subject.userId,
        priority: f.priority ?? 0,
      })
      .returning({ id: report.id });
    if (created) void import("./ai-judge").then((m) => m.judgeLater("report", created.id));
  }
}

/** Rules where repeated attempts earn a warning on their own. */
const REPEAT_RULES: ReportReason[] = [
  "harassment",
  "sexual",
  "child_safety",
  "violence",
  "phishing",
  "malware",
];
export const REPEAT_LIMIT = 5;

/**
 * A blocked attempt. Logged (rule and field, not the text). Someone who keeps trying gets an
 * automatic warning: five blocks in a day, once a day at most. Staff review that warning.
 */
export async function recordBlock(userId: string, hit: Hit, where: string) {
  await db()
    .insert(auditLog)
    .values({
      actorId: userId,
      action: "automod.block",
      targetType: where,
      metadata: { rule: hit.rule, id: hit.id, field: hit.field ?? null },
    });
  if (!REPEAT_RULES.includes(hit.rule)) return;
  const since = new Date(Date.now() - 86_400_000);
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, userId),
        eq(auditLog.action, "automod.block"),
        gt(auditLog.createdAt, since),
        inArray(sql`${auditLog.metadata}->>'rule'`, REPEAT_RULES),
      ),
    );
  if (n < REPEAT_LIMIT) return;
  const { autoWarn } = await import("./enforcement");
  await autoWarn(userId, hit, since);
}

/**
 * Screens a dashboard save: returns an error to show if it's refused, or null to go ahead.
 * Flags are filed straight away (the save itself may still fail validation later; a stray flag
 * costs a moderator a click, a missed one costs more).
 */
export async function screen(
  user: { id: string; role?: string | null },
  data: unknown,
  subject: Omit<Subject, "userId"> = {},
  where = "page",
): Promise<{ ok: false; error: string; fields?: Record<string, string> } | null> {
  const result = await check(data, { role: user.role });
  if (result.block) {
    await recordBlock(user.id, result.block, where);
    const error = result.block.message;
    return {
      ok: false,
      error,
      fields: result.block.field ? { [result.block.field]: error } : undefined,
    };
  }
  if (result.flags.length) await recordFlags({ userId: user.id, ...subject }, result.flags);
  const strings = stringsIn(data).filter((s) => !s.url);
  // A page's name and bio are fixed by auto-mod itself when the AI finds a problem; the rest of
  // the text is flagged for staff.
  const fixable = subject.profileId ? strings.filter((s) => FIXABLE[s.field] && s.text) : [];
  for (const s of fixable)
    later(() =>
      aiFix({ userId: user.id, profileId: subject.profileId }, FIXABLE[s.field]!, s.text),
    );
  const text = strings
    .filter((s) => !fixable.includes(s))
    .map((s) => s.text)
    .join("\n");
  if (text.length >= 3) later(() => aiText({ userId: user.id, ...subject }, text));
  return null;
}

// ---------------------------------------------------------------------------------------------
// Workers AI. Off when the AI binding isn't there (local development, tests).

type AiBinding = { run(model: string, input: unknown): Promise<unknown> };

async function ai(): Promise<AiBinding | null> {
  if (process.env.KV_FS_FALLBACK === "1") return null;
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    return ((bindings as { AI?: AiBinding }).AI ?? null) as AiBinding | null;
  } catch {
    return null;
  }
}

/** Llama Guard 3 categories, mapped to Refract's rules. Unlisted ones are ignored. */
const GUARD: Record<string, { rule: ReportReason; priority: number; name: string }> = {
  S1: { rule: "violence", priority: 1, name: "violent crime" },
  S2: { rule: "illegal", priority: 0, name: "illegal activity" },
  S3: { rule: "sexual", priority: 1, name: "sex crimes" },
  S4: { rule: "child_safety", priority: 2, name: "child exploitation" },
  S7: { rule: "harassment", priority: 1, name: "private information" },
  S9: { rule: "violence", priority: 1, name: "weapons" },
  S10: { rule: "hate", priority: 0, name: "hate" },
  S11: { rule: "harassment", priority: 1, name: "self-harm" },
  S12: { rule: "sexual", priority: 0, name: "sexual content" },
};

export { readGuard };

/** Llama Guard's findings for a text, mapped to rules. Null when the AI isn't available. */
async function guard(text: string) {
  const model = await ai();
  if (!model) return null;
  const out = await model.run("@cf/meta/llama-guard-3-8b", {
    messages: [{ role: "user", content: text.slice(0, 4000) }],
    max_tokens: 32,
  });
  return readGuard(out)
    .map((c) => GUARD[c])
    .filter((g): g is NonNullable<typeof g> => !!g);
}

/** Profile fields auto-mod fixes itself, and the fix for each. */
const FIXABLE: Record<string, FixAction> = {
  displayName: "reset_display_name",
  bio: "blank_bio",
};

const FIELD_NAME: Partial<Record<FixAction, string>> = {
  reset_display_name: "display name",
  blank_bio: "bio",
  reset_username: "username",
};

/**
 * A name, bio or username the AI finds a problem with is fixed straight away: the person gets a
 * notice saying what and why (no strike), staff review it first in Decisions, and undoing it puts
 * the old value back. Only if the field still says what was checked.
 */
export async function aiFix(
  subject: { userId: string; profileId?: string | null },
  action: FixAction,
  text: string,
) {
  try {
    const found = await guard(text);
    if (!found?.length) return;
    const g = [...found].sort((a, b) => b.priority - a.priority)[0]!;
    await applyFix({
      userId: subject.userId,
      profileId: subject.profileId,
      action,
      rule: g.rule,
      expect: text,
      source: "auto",
      reason: `Our automatic check found ${g.name} in your ${FIELD_NAME[action]}, which isn't allowed on Refract. ${FIXES[action].text} A member of staff reviews every automatic decision, and you can appeal if you think it's wrong.`,
    });
  } catch (e) {
    if (!(e instanceof EnforcementError)) console.error("automod ai fix", e);
  }
}

/** Text the rules let through, checked by Llama Guard. Findings become flags, never blocks. */
export async function aiText(subject: Subject, text: string) {
  try {
    const found = await guard(text);
    if (!found) return;
    const flags: Hit[] = found.map((g) => ({
      id: `ai.text.${g.rule}`,
      rule: g.rule,
      severity: "flag",
      message: `AI check: may contain ${g.name}.`,
      match: text.slice(0, 500),
      priority: g.priority,
    }));
    if (flags.length) await recordFlags(subject, flags);
  } catch (e) {
    console.error("automod ai text", e);
  }
}

/**
 * An uploaded image, checked before it's stored. `unsafe` is refused, `unsure` is stored and
 * flagged. Without Workers AI (or if it fails) the image is allowed: people can still report it.
 */
export async function aiImage(bytes: Uint8Array, mime: string): Promise<ImageVerdict | null> {
  const model = await ai();
  if (!model) return null;
  try {
    const out = await model.run(IMAGE_MODEL, {
      messages: imageMessages(`data:${mime};base64,${toBase64(bytes)}`),
      max_tokens: 60,
      temperature: 0,
    } as never);
    return readImageVerdict(out);
  } catch (e) {
    console.error("automod ai image", e);
    return null;
  }
}

/** Screens an upload. Returns an error message if it's refused. */
export async function screenImage(
  user: { id: string },
  bytes: Uint8Array,
  mime: string,
  subject: Omit<Subject, "userId"> = {},
): Promise<string | null> {
  const v = await aiImage(bytes, mime);
  if (!v || v.verdict === "safe") return null;
  const hit: Hit = {
    id: `ai.image.${v.category}`,
    rule: v.category ?? "sexual",
    severity: v.verdict === "unsafe" ? "block" : "flag",
    message:
      v.verdict === "unsafe"
        ? "This image can't be used: it looks like nudity, sexual content or gore, which aren't allowed on Refract."
        : "AI check: the image may be suggestive or graphic.",
    match: subject.mediaKey ?? "upload",
    priority: v.category === "child_safety" ? 2 : 1,
  };
  if (hit.severity === "block") {
    await recordBlock(user.id, hit, "upload");
    return hit.message;
  }
  await recordFlags({ userId: user.id, ...subject }, [hit]);
  return null;
}
