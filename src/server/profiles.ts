import "server-only";
import { limitReached, publicLinkData, readLinkAccess } from "@/lib/validation/link-access";
import { and, asc, eq, gt, inArray, isNull, lte, max, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import type { toBlockRow } from "@/lib/validation/blocks";
import { readBadges, readExtras, type Badge, type ProfileExtras } from "@/lib/validation/details";
import { block, profile, user } from "@/db/schema";
import type { Embed } from "@/lib/platforms";
import { defaultTheme, type Theme } from "@/lib/validation/theme";

/*
 * All profile data access lives here. Every mutation takes the acting user's id and scopes its
 * WHERE clause to rows that user owns, so a forged id can never touch someone else's data.
 */

export async function createProfileForUser(input: {
  userId: string;
  username: string;
  displayName: string;
}) {
  await db()
    .insert(profile)
    .values({
      userId: input.userId,
      slug: input.username.toLowerCase(),
      displayName: input.displayName,
      theme: defaultTheme,
    })
    .onConflictDoNothing();
}

export async function isSlugTaken(slug: string) {
  const [row] = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(sql`lower(${profile.slug}) = ${slug.toLowerCase()}`)
    .limit(1);
  if (row) return true;
  const [u] = await db()
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, slug.toLowerCase()))
    .limit(1);
  return !!u;
}

export async function getOwnProfile(userId: string) {
  const [p] = await db()
    .select()
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt))
    .limit(1);
  if (!p) return null;
  const blocks = await db()
    .select()
    .from(block)
    .where(eq(block.profileId, p.id))
    .orderBy(asc(block.position));
  return { ...p, blocks };
}

/** Public view: only published, unsuspended pages of active users, and only live, visible blocks. */
export async function getPublicProfile(slug: string) {
  const now = new Date();
  const bySlug = sql`lower(${profile.slug}) = ${slug.toLowerCase()}`;
  // One round trip: the hot path for every page view.
  const [[row], blocks] = await db().batch([
    db()
      .select({ profile, banned: user.banned })
      .from(profile)
      .innerJoin(user, eq(user.id, profile.userId))
      .where(and(bySlug, eq(profile.published, true), isNull(profile.suspendedAt)))
      .limit(1),
    db()
      .select({
        id: block.id,
        type: block.type,
        title: block.title,
        url: block.url,
        featured: block.featured,
        data: block.data,
      })
      .from(block)
      .innerJoin(profile, eq(profile.id, block.profileId))
      .where(
        and(
          bySlug,
          eq(block.visible, true),
          ne(block.safety, "flagged"),
          or(isNull(block.startsAt), lte(block.startsAt, now)),
          or(isNull(block.endsAt), gt(block.endsAt, now)),
        ),
      )
      .orderBy(asc(block.position)),
  ]);
  if (!row || row.banned) return null;
  const p = row.profile;
  // Never expose owner ids or moderation state on public pages.
  return {
    id: p.id,
    slug: p.slug,
    displayName: p.displayName,
    bio: p.bio,
    theme: p.theme,
    avatarKey: p.avatarKey,
    verifiedDomain: p.verifiedDomain,
    extras: readExtras(p.details),
    badges: readBadges(p.badges),
    viewCount: p.viewCount,
    // Links: drop ones whose click limit is used up, and never send lock secrets to the page.
    blocks: blocks
      .filter((b) => b.type !== "link" || !limitReached(readLinkAccess(b.data)))
      .map((b) => {
        if (b.type !== "link") return b;
        const data = publicLinkData(b.data);
        // A locked link's destination stays private until it's unlocked.
        return { ...b, url: data.lock === "none" ? b.url : null, data };
      }),
  };
}

/** Target of a public link click, or null if the link isn't publicly reachable. */
export async function getLinkTarget(blockId: string) {
  const now = new Date();
  const [row] = await db()
    .select({
      url: block.url,
      type: block.type,
      title: block.title,
      data: block.data,
      safety: block.safety,
      profileId: block.profileId,
      ownerId: profile.userId,
      slug: profile.slug,
    })
    .from(block)
    .innerJoin(profile, eq(profile.id, block.profileId))
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        eq(block.id, blockId),
        inArray(block.type, ["link", "social", "image", "card"]),
        eq(block.visible, true),
        eq(profile.published, true),
        isNull(profile.suspendedAt),
        or(isNull(user.banned), eq(user.banned, false)),
        or(isNull(block.startsAt), lte(block.startsAt, now)),
        or(isNull(block.endsAt), gt(block.endsAt, now)),
      ),
    )
    .limit(1);
  return row?.url ? row : null;
}

/** Owner of a live public profile, for attributing analytics. Null if the page isn't public. */
export async function getLiveProfileOwner(profileId: string) {
  const [row] = await db()
    .select({ ownerId: profile.userId, banned: user.banned })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(and(eq(profile.id, profileId), eq(profile.published, true), isNull(profile.suspendedAt)))
    .limit(1);
  return row && !row.banned ? row.ownerId : null;
}

async function ownedProfileId(userId: string) {
  const [p] = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(eq(profile.userId, userId))
    .limit(1);
  return p?.id ?? null;
}

export async function updateProfileDetails(
  userId: string,
  data: { displayName: string; bio: string },
) {
  await db().update(profile).set(data).where(eq(profile.userId, userId));
}

export async function updateExtras(userId: string, extras: ProfileExtras) {
  await db().update(profile).set({ details: extras }).where(eq(profile.userId, userId));
}

/** Staff only: callers must check the admin role. Returns the profile's slug, or null. */
export async function setBadges(slug: string, badges: Badge[]) {
  const [row] = await db()
    .update(profile)
    .set({ badges })
    .where(sql`lower(${profile.slug}) = ${slug.toLowerCase()}`)
    .returning({ id: profile.id, slug: profile.slug });
  return row ?? null;
}

export async function getBadges(slug: string) {
  const [row] = await db()
    .select({ slug: profile.slug, displayName: profile.displayName, badges: profile.badges })
    .from(profile)
    .where(sql`lower(${profile.slug}) = ${slug.toLowerCase()}`)
    .limit(1);
  return row ? { ...row, badges: readBadges(row.badges) } : null;
}

/** Integration settings of a live public page, or null. */
export async function getPresenceSettings(profileId: string) {
  const [row] = await db()
    .select({ details: profile.details })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        eq(profile.id, profileId),
        eq(profile.published, true),
        isNull(profile.suspendedAt),
        or(isNull(user.banned), eq(user.banned, false)),
      ),
    )
    .limit(1);
  if (!row) return null;
  const { discordId, lastfm } = readExtras(row.details);
  return discordId || lastfm ? { discordId, lastfm } : null;
}

export async function setPublished(userId: string, published: boolean) {
  await db().update(profile).set({ published }).where(eq(profile.userId, userId));
}

export async function saveTheme(userId: string, theme: Theme) {
  await db().update(profile).set({ theme }).where(eq(profile.userId, userId));
}

/** Points the profile at a new avatar and returns the previous key so the caller can delete it. */
export async function setAvatar(userId: string, avatarKey: string | null) {
  const [old] = await db()
    .select({ avatarKey: profile.avatarKey })
    .from(profile)
    .where(eq(profile.userId, userId))
    .limit(1);
  await db().update(profile).set({ avatarKey }).where(eq(profile.userId, userId));
  return old?.avatarKey ?? null;
}

async function insertBlock(
  userId: string,
  values: {
    type: (typeof block.$inferInsert)["type"];
    title: string;
    url?: string | null;
    data?: Record<string, unknown>;
  },
  maxBlocks: number,
) {
  const profileId = await ownedProfileId(userId);
  if (!profileId) throw new Error("No profile");
  const [{ count, top }] = await db()
    .select({ count: sql<number>`count(*)::int`, top: max(block.position) })
    .from(block)
    .where(eq(block.profileId, profileId));
  if (count >= maxBlocks)
    return { ok: false as const, error: `Your plan allows up to ${maxBlocks} blocks` };
  const [row] = await db()
    .insert(block)
    .values({ profileId, ...values, position: (top ?? -1) + 1 })
    .returning({ id: block.id });
  return { ok: true as const, id: row.id };
}

export const addLink = (userId: string, data: { title: string; url: string }, maxBlocks: number) =>
  insertBlock(userId, { type: "link", ...data }, maxBlocks);

export const addHeader = (userId: string, data: { title: string }, maxBlocks: number) =>
  insertBlock(userId, { type: "header", ...data }, maxBlocks);

export const addSocial = (userId: string, data: { url: string }, maxBlocks: number) =>
  insertBlock(userId, { type: "social", title: "", url: data.url }, maxBlocks);

export const addEmbed = (
  userId: string,
  data: { title: string; url: string; embed: Embed },
  maxBlocks: number,
) =>
  insertBlock(
    userId,
    { type: "embed", title: data.title, url: data.url, data: data.embed },
    maxBlocks,
  );

export const addContent = (userId: string, row: ReturnType<typeof toBlockRow>, maxBlocks: number) =>
  insertBlock(userId, row, maxBlocks);

/** Replaces a content block's settings; the type can't change. A new image link is re-checked. */
export async function updateContent(
  userId: string,
  blockId: string,
  row: ReturnType<typeof toBlockRow>,
) {
  const rows = await db()
    .update(block)
    .set({
      title: row.title,
      url: row.url,
      data: row.data,
      ...(row.url ? { safety: "unchecked" as const, safetyCheckedAt: null } : {}),
    })
    .where(and(ownsBlock(userId, blockId), eq(block.type, row.type), ne(block.safety, "flagged")))
    .returning({ id: block.id });
  return rows.length > 0;
}

const ownsBlock = (userId: string, blockId: string) =>
  and(
    eq(block.id, blockId),
    sql`${block.profileId} in (select ${profile.id} from ${profile} where ${profile.userId} = ${userId})`,
  );

export async function updateLink(
  userId: string,
  blockId: string,
  data: { title: string; url: string },
) {
  // A changed URL must be re-checked by the link-safety scanner, but a link disabled by
  // moderation stays disabled: editing it must not be a way around the decision.
  const rows = await db()
    .update(block)
    .set({ ...data, safety: "unchecked", safetyCheckedAt: null })
    .where(and(ownsBlock(userId, blockId), ne(block.safety, "flagged")))
    .returning({ id: block.id });
  return rows.length > 0;
}

export async function updateHeader(userId: string, blockId: string, data: { title: string }) {
  await db()
    .update(block)
    .set(data)
    .where(and(ownsBlock(userId, blockId), eq(block.type, "header")));
}

export async function updateLinkSettings(
  userId: string,
  blockId: string,
  data: { featured: boolean; startsAt: string | null; endsAt: string | null },
) {
  await db()
    .update(block)
    .set({
      featured: data.featured,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
      endsAt: data.endsAt ? new Date(data.endsAt) : null,
    })
    .where(and(ownsBlock(userId, blockId), eq(block.type, "link")));
}

/** A link's stored data, for the owner only. */
export async function getOwnLinkData(userId: string, blockId: string) {
  const [row] = await db()
    .select({ data: block.data })
    .from(block)
    .where(and(ownsBlock(userId, blockId), eq(block.type, "link")));
  return row ? (row.data ?? {}) : null;
}

/** Replaces a link's data. Fails (false) when the short code is taken by another link. */
export async function setOwnLinkData(
  userId: string,
  blockId: string,
  data: Record<string, unknown>,
) {
  try {
    await db()
      .update(block)
      .set({ data })
      .where(and(ownsBlock(userId, blockId), eq(block.type, "link")));
    return true;
  } catch (error) {
    const code =
      (error as { code?: string; cause?: { code?: string } }).code ??
      (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") return false;
    throw error;
  }
}

export async function setLinkVisible(userId: string, blockId: string, visible: boolean) {
  await db().update(block).set({ visible }).where(ownsBlock(userId, blockId));
}

export async function deleteLink(userId: string, blockId: string) {
  await db().delete(block).where(ownsBlock(userId, blockId));
}

/**
 * Rewrites positions in one atomic batch. Social icons and page content are ordered separately,
 * so `orderedIds` must be exactly the owner's blocks of one of those groups.
 */
export async function reorderLinks(userId: string, orderedIds: string[]) {
  const profileId = await ownedProfileId(userId);
  if (!profileId || orderedIds.length === 0) return false;
  const current = await db()
    .select({ id: block.id, type: block.type })
    .from(block)
    .where(eq(block.profileId, profileId));
  const isSocial = current.find((b) => b.id === orderedIds[0])?.type === "social";
  const group = new Set(current.filter((b) => (b.type === "social") === isSocial).map((b) => b.id));
  if (
    orderedIds.length !== group.size ||
    new Set(orderedIds).size !== orderedIds.length ||
    !orderedIds.every((id) => group.has(id))
  ) {
    return false;
  }
  const updates = orderedIds.map((id, position) =>
    db()
      .update(block)
      .set({ position })
      .where(and(eq(block.id, id), eq(block.profileId, profileId))),
  );
  if (updates.length) await db().batch(updates as [(typeof updates)[number], ...typeof updates]);
  return true;
}

/** Id of a live public page, without its blocks. Null for drafts, hidden pages and bans. */
export async function getPublicProfileId(slug: string) {
  const [row] = await db()
    .select({ id: profile.id })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        sql`lower(${profile.slug}) = ${slug.toLowerCase()}`,
        eq(profile.published, true),
        isNull(profile.suspendedAt),
        or(isNull(user.banned), eq(user.banned, false)),
      ),
    )
    .limit(1);
  return row?.id ?? null;
}
