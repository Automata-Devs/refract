import "server-only";
import { and, asc, eq, gt, isNull, lte, max, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { block, profile, user } from "@/db/schema";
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
  const [row] = await db()
    .select({ profile, banned: user.banned })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        sql`lower(${profile.slug}) = ${slug.toLowerCase()}`,
        eq(profile.published, true),
        isNull(profile.suspendedAt),
      ),
    )
    .limit(1);
  if (!row || row.banned) return null;
  const now = new Date();
  const blocks = await db()
    .select({
      id: block.id,
      type: block.type,
      title: block.title,
      url: block.url,
      featured: block.featured,
      data: block.data,
    })
    .from(block)
    .where(
      and(
        eq(block.profileId, row.profile.id),
        eq(block.visible, true),
        or(isNull(block.startsAt), lte(block.startsAt, now)),
        or(isNull(block.endsAt), gt(block.endsAt, now)),
      ),
    )
    .orderBy(asc(block.position));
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
    blocks,
  };
}

/** Target of a public link click, or null if the link isn't publicly reachable. */
export async function getLinkTarget(blockId: string) {
  const now = new Date();
  const [row] = await db()
    .select({
      url: block.url,
      safety: block.safety,
      profileId: block.profileId,
      slug: profile.slug,
    })
    .from(block)
    .innerJoin(profile, eq(profile.id, block.profileId))
    .innerJoin(user, eq(user.id, profile.userId))
    .where(
      and(
        eq(block.id, blockId),
        eq(block.type, "link"),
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

/** All media keys a user owns, for cleanup on account deletion. */
export async function mediaKeysOf(userId: string) {
  const rows = await db()
    .select({ avatarKey: profile.avatarKey, bannerKey: profile.bannerKey })
    .from(profile)
    .where(eq(profile.userId, userId));
  return rows.flatMap((r) => [r.avatarKey, r.bannerKey]).filter((k): k is string => !!k);
}

async function insertBlock(
  userId: string,
  values: { type: "link" | "header"; title: string; url?: string },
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
  // A changed URL must be re-checked by the link-safety scanner.
  await db()
    .update(block)
    .set({ ...data, safety: "unchecked", safetyCheckedAt: null })
    .where(ownsBlock(userId, blockId));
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

export async function setLinkVisible(userId: string, blockId: string, visible: boolean) {
  await db().update(block).set({ visible }).where(ownsBlock(userId, blockId));
}

export async function deleteLink(userId: string, blockId: string) {
  await db().delete(block).where(ownsBlock(userId, blockId));
}

/** Rewrites positions in one atomic batch. `orderedIds` must be exactly the owner's block ids. */
export async function reorderLinks(userId: string, orderedIds: string[]) {
  const profileId = await ownedProfileId(userId);
  if (!profileId) return false;
  const current = await db()
    .select({ id: block.id })
    .from(block)
    .where(eq(block.profileId, profileId));
  const owned = new Set(current.map((b) => b.id));
  if (
    orderedIds.length !== owned.size ||
    new Set(orderedIds).size !== orderedIds.length ||
    !orderedIds.every((id) => owned.has(id))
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
