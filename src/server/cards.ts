import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { block } from "@/db/schema";
import {
  cardDataSchema,
  discordInfo,
  githubInfo,
  parseCardUrl,
  type CardInfo,
  type CardTarget,
} from "@/lib/cards";

const STALE_MS = 6 * 3_600_000;
const UA = "Refract/1.0 (+https://refractbio.cc; profile cards)";

/** `null` when the thing doesn't exist (404); `undefined` when the service couldn't be reached. */
export async function fetchCardInfo(t: CardTarget): Promise<CardInfo | null | undefined> {
  const url =
    t.provider === "github"
      ? `https://api.github.com/repos/${encodeURIComponent(t.owner)}/${encodeURIComponent(t.repo)}`
      : `https://discord.com/api/v10/invites/${encodeURIComponent(t.code)}?with_counts=true`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: t.provider === "github" ? "application/vnd.github+json" : "application/json",
      },
      signal: AbortSignal.timeout(5000),
      // Workers refuse "error"; a redirect then simply counts as a failed answer.
      redirect: "manual",
    });
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) return undefined;
    const json: unknown = await res.json();
    return t.provider === "github" ? githubInfo(json) : discordInfo(json);
  } catch {
    return undefined;
  }
}

/**
 * Refreshes card blocks whose data is older than six hours. Runs after a page view, so a slow
 * API never delays the page; a failed fetch keeps the old data and waits for the next period.
 */
export async function refreshStaleCards(
  blocks: { id: string; type: string; url: string | null; data: unknown }[],
  now = Date.now(),
) {
  const stale = blocks
    .filter((b) => b.type === "card" && b.url)
    .filter((b) => {
      const d = cardDataSchema.safeParse(b.data);
      return !d.success || now - new Date(d.data.fetchedAt).getTime() > STALE_MS;
    })
    .slice(0, 3);
  await Promise.all(
    stale.map(async (b) => {
      const target = parseCardUrl(b.url!);
      if (!target) return;
      const old = cardDataSchema.safeParse(b.data);
      const info = await fetchCardInfo(target);
      if (info === undefined && !old.success) return;
      const data = {
        info: info ?? (old.success ? old.data.info : null),
        fetchedAt: new Date(now).toISOString(),
        gone: info === null,
      };
      if (!data.info) return;
      await db()
        .update(block)
        .set({ data })
        .where(and(eq(block.id, b.id), inArray(block.type, ["card"])));
    }),
  );
}
