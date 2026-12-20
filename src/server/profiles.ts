import "server-only";
import { bannedNow, notBanned } from "./bans";
import { limitReached, publicLinkData, readLinkAccess } from "@/lib/validation/link-access";
import { after } from "next/server";
import { and, asc, eq, gt, inArray, isNull, lte, max, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import type { toBlockRow } from "@/lib/validation/blocks";
import { roleBadges } from "@/lib/roles";
import {
  readBadges,
  readExtras,
  type GrantedBadge,
  type ProfileExtras,
} from "@/lib/validation/details";
import { account, block, chatSettings, profile, user } from "@/db/schema";
import type { Embed } from "@/lib/platforms";
import type { LinkIcon } from "@/lib/link-icons";
import type { LinkLook } from "@/lib/link-look";
import { defaultTheme, readTheme, type Theme } from "@/lib/validation/theme";
import { can } from "@/config/plans";
import { withoutPlus, withoutPlusExtras } from "@/lib/plus";
import { readLock } from "./page-lock";
import { planOf } from "./billing";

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

/** A page and the account that must own it. Page-level writes are scoped to both. */
export type PageRef = { userId: string; profileId: string };

export const ownedBy = (page: PageRef) =>
  and(eq(profile.id, page.profileId), eq(profile.userId, page.userId));

/** The user's pages, oldest (their username page) first. */
export async function listOwnPages(userId: string) {
  return db()
    .select({
      id: profile.id,
      slug: profile.slug,
      displayName: profile.displayName,
      avatarKey: profile.avatarKey,
      published: profile.published,
      suspended: sql<boolean>`${profile.suspendedAt} is not null`,
      viewCount: profile.viewCount,
      createdAt: profile.createdAt,
    })
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt));
}

/**
 * One of the user's pages with its blocks: `profileId` if they own it, otherwise their first page.
 * Null only for accounts without any page (OAuth sign-ups before onboarding).
 */
export async function getOwnProfile(userId: string, profileId?: string | null) {
  const rows = await db()
    .select()
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt));
  const p = rows.find((r) => r.id === profileId) ?? rows[0];
  if (!p) return null;
  const blocks = await db()
    .select()
    .from(block)
    .where(eq(block.profileId, p.id))
    .orderBy(asc(block.position));
  return { ...p, blocks };
}

/** When the account was made and its role, for automatic badges. */
export async function badgeFacts(userId: string) {
  const [row] = await db()
    .select({ createdAt: user.createdAt, role: user.role, uid: user.uid })
    .from(user)
    .where(eq(user.id, userId));
  return {
    joinedAt: row?.createdAt.toISOString(),
    team: roleBadges(row?.role),
    uid: row?.uid,
  };
}

/** The user's first page (their username page), as a reference for page-level writes. */
export async function firstPage(userId: string): Promise<PageRef | null> {
  const [row] = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt))
    .limit(1);
  return row ? { userId, profileId: row.id } : null;
}

/** The page if the user owns it, without blocks. */
export async function getOwnPage(page: PageRef) {
  const [row] = await db().select().from(profile).where(ownedBy(page)).limit(1);
  return row ?? null;
}

/**
 * A new page for an existing account. Fails when the plan's page limit is reached or the address
 * is taken (also by a username: page addresses and usernames share one namespace).
 */
export async function createPage(
  userId: string,
  input: { slug: string; displayName: string },
  maxPages: number,
): Promise<{ ok: true; id: string } | { ok: false; field?: "slug"; error: string }> {
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(profile)
    .where(eq(profile.userId, userId));
  if (n >= maxPages) {
    return { ok: false, error: `You can have up to ${maxPages} pages` };
  }
  const taken = { ok: false as const, field: "slug" as const, error: "This address is taken" };
  if (await isSlugTaken(input.slug)) return taken;
  try {
    const [row] = await db()
      .insert(profile)
      .values({
        userId,
        slug: input.slug.toLowerCase(),
        displayName: input.displayName,
        theme: defaultTheme,
      })
      .returning({ id: profile.id });
    return { ok: true, id: row.id };
  } catch (error) {
    const code =
      (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") return taken;
    throw error;
  }
}

/**
 * Deletes one of the user's pages and its blocks. The last page can't be deleted (delete the
 * account instead). Returns the deleted page's slug, or null.
 */
export async function deletePage(page: PageRef) {
  const [{ n }] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(profile)
    .where(eq(profile.userId, page.userId));
  if (n <= 1) return null;
  const [row] = await db().delete(profile).where(ownedBy(page)).returning({ slug: profile.slug });
  return row?.slug ?? null;
}

/**
 * Whether a name is used by an extra page (not someone's username page). Sign-ups can't take it,
 * since the address already belongs to that page.
 */
export async function isExtraPageSlug(slug: string) {
  const [row] = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(
      and(
        sql`lower(${profile.slug}) = ${slug.toLowerCase()}`,
        sql`not exists (select 1 from ${user} where lower(${user.username}) = ${slug.toLowerCase()})`,
      ),
    )
    .limit(1);
  return !!row;
}

/** Public view: only published, unsuspended pages of active users, and only live, visible blocks. */
export async function getPublicProfile(slug: string) {
  const now = new Date();
  const bySlug = sql`lower(${profile.slug}) = ${slug.toLowerCase()}`;
  // One round trip: the hot path for every page view.
  const [[row], blocks] = await db().batch([
    db()
      .select({
        profile,
        banned: user.banned,
        banExpires: user.banExpires,
        role: user.role,
        plan: user.plan,
        joinedAt: user.createdAt,
        uid: user.uid,
        username: user.username,
        chatAllow: chatSettings.allow,
        chatButton: chatSettings.showButton,
        discordId: account.accountId,
      })
      .from(profile)
      .innerJoin(user, eq(user.id, profile.userId))
      .leftJoin(chatSettings, eq(chatSettings.userId, user.id))
      .leftJoin(account, and(eq(account.userId, user.id), eq(account.providerId, "discord")))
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
  if (!row || bannedNow(row)) return null;
  const p = row.profile;
  // Refract Prism lapsed (or never bought): show the page with the free look and the badge.
  const plan = planOf(row);
  const plus = can(plan, "plusLook");
  const saved = readExtras(p.details);
  const extras = can(plan, "sharePreview") ? saved : withoutPlusExtras(saved);
  // A password only holds while the owner has Prism; a lapsed lock opens the page again.
  const lock = can(plan, "pageLock") && !!readLock(p.details);
  // Never expose owner ids or moderation state on public pages.
  return {
    id: p.id,
    slug: p.slug,
    displayName: p.displayName,
    bio: p.bio,
    theme: plus ? p.theme : withoutPlus(readTheme(p.theme)),
    avatarKey: p.avatarKey,
    verifiedDomain: p.verifiedDomain,
    extras,
    badges: readBadges(p.badges),
    team: roleBadges(row.role).filter((b) => !extras.hiddenBadges.includes(b)),
    /** Behind a password: the page shows the unlock form until the visitor has the cookie. */
    locked: !!lock,
    viewCount: p.viewCount,
    joinedAt: row.joinedAt.toISOString(),
    uid: row.uid,
    /** Bought or was gifted Refract Prism (the stored plan, not the "everything's free" fallback). */
    premium: row.plan === "plus",
    /** The owner's linked Discord user id, only when they chose to show it on the page. */
    discord: extras.showDiscord ? row.discordId : null,
    /** The owner's username for the Message button, unless they've turned it or messages off. */
    messageTo:
      row.username && (row.chatAllow ?? "everyone") !== "nobody" && (row.chatButton ?? true)
        ? row.username
        : null,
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
        notBanned(),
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
    .select({ ownerId: profile.userId, banned: user.banned, banExpires: user.banExpires })
    .from(profile)
    .innerJoin(user, eq(user.id, profile.userId))
    .where(and(eq(profile.id, profileId), eq(profile.published, true), isNull(profile.suspendedAt)))
    .limit(1);
  return row && !bannedNow(row) ? row.ownerId : null;
}

export async function updateProfileDetails(
  page: PageRef,
  data: { displayName: string; bio: string },
) {
  await db().update(profile).set(data).where(ownedBy(page));
}

/**
 * Saves some of the page's extras and keeps the rest, so the Profile screen and the Badges screen
 * can't overwrite each other's settings.
 */
export async function updateExtras(page: PageRef, extras: Partial<ProfileExtras>) {
  await db()
    .update(profile)
    .set({ details: sql`${profile.details} || ${JSON.stringify(extras)}::jsonb` })
    .where(ownedBy(page));
}

/** Staff only: callers must check the admin role. Returns the profile's slug, or null. */
export async function setBadges(slug: string, badges: GrantedBadge[]) {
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
        notBanned(),
      ),
    )
    .limit(1);
  if (!row) return null;
  const { discordId, lastfm } = readExtras(row.details);
  return discordId || lastfm ? { discordId, lastfm } : null;
}

export async function setPublished(page: PageRef, published: boolean) {
  await db().update(profile).set({ published }).where(ownedBy(page));
}

export async function saveTheme(page: PageRef, theme: Theme) {
  await db().update(profile).set({ theme }).where(ownedBy(page));
}

/** Points the profile at a new avatar and returns the previous key so the caller can delete it. */
export async function setAvatar(page: PageRef, avatarKey: string | null) {
  const [old] = await db()
    .select({ avatarKey: profile.avatarKey })
    .from(profile)
    .where(ownedBy(page))
    .limit(1);
  if (!old) return null;
  await db().update(profile).set({ avatarKey }).where(ownedBy(page));
  return old.avatarKey ?? null;
}

async function insertBlock(
  page: PageRef,
  values: {
    type: (typeof block.$inferInsert)["type"];
    title: string;
    url?: string | null;
    data?: Record<string, unknown>;
  },
  maxBlocks: number,
) {
  if (!(await getOwnPage(page))) throw new Error("No profile");
  const profileId = page.profileId;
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
  if (values.url) scan([row.id]);
  return { ok: true as const, id: row.id };
}

/** Has the link scanner look at new or changed links once the save is done. */
function scan(ids: string[]) {
  if (!ids.length) return;
  // Loaded when used: the scanner's own imports lead back to this file.
  const task = async () => {
    await (await import("./link-scan")).scanAll(ids);
  };
  try {
    after(task);
  } catch {
    void task().catch((e) => console.error("link scan", e));
  }
}

/**
 * Adds imported links and social icons in one go, after the existing blocks and in the order
 * given, up to the plan's block limit. Returns how many were added.
 */
export async function addImported(
  page: PageRef,
  rows: { type: "link" | "social"; title: string; url: string }[],
  maxBlocks: number,
) {
  if (!(await getOwnPage(page))) throw new Error("No profile");
  const [{ count, top }] = await db()
    .select({ count: sql<number>`count(*)::int`, top: max(block.position) })
    .from(block)
    .where(eq(block.profileId, page.profileId));
  const take = rows.slice(0, Math.max(0, maxBlocks - count));
  if (take.length) {
    const added = await db()
      .insert(block)
      .values(
        take.map((r, i) => ({
          profileId: page.profileId,
          type: r.type,
          title: r.type === "social" ? "" : r.title,
          url: r.url,
          position: (top ?? -1) + 1 + i,
        })),
      )
      .returning({ id: block.id });
    // The hourly scan picks up the rest of a big import.
    scan(added.slice(0, 5).map((b) => b.id));
  }
  return take.length;
}

export const addLink = (page: PageRef, data: { title: string; url: string }, maxBlocks: number) =>
  insertBlock(page, { type: "link", ...data }, maxBlocks);

export const addHeader = (page: PageRef, data: { title: string }, maxBlocks: number) =>
  insertBlock(page, { type: "header", ...data }, maxBlocks);

export const addSocial = (page: PageRef, data: { url: string }, maxBlocks: number) =>
  insertBlock(page, { type: "social", title: "", url: data.url }, maxBlocks);

export const addEmbed = (
  page: PageRef,
  data: { title: string; url: string; embed: Embed },
  maxBlocks: number,
) =>
  insertBlock(
    page,
    { type: "embed", title: data.title, url: data.url, data: data.embed },
    maxBlocks,
  );

export const addContent = (page: PageRef, row: ReturnType<typeof toBlockRow>, maxBlocks: number) =>
  insertBlock(page, row, maxBlocks);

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
  if (row.url) scan(rows.map((r) => r.id));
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
    // Links only: a GitHub or Discord card shows details looked up for its own address.
    .where(and(ownsBlock(userId, blockId), eq(block.type, "link"), ne(block.safety, "flagged")))
    .returning({ id: block.id });
  scan(rows.map((r) => r.id));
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
  data: {
    featured: boolean;
    startsAt: string | null;
    endsAt: string | null;
    icon?: LinkIcon;
    look?: LinkLook;
  },
) {
  // These live in `data` next to lock and short-link settings, which they must not touch: the old
  // values are taken out and only the ones that differ from the default are put back.
  const drop: string[] = [];
  const put: Record<string, unknown> = {};
  if (data.icon) {
    drop.push("icon");
    if (data.icon.kind !== "auto") put.icon = data.icon;
  }
  if (data.look) {
    drop.push("image", "note", "size");
    if (data.look.image) put.image = data.look.image;
    if (data.look.note) put.note = data.look.note;
    if (data.look.size !== "auto") put.size = data.look.size;
  }
  await db()
    .update(block)
    .set({
      featured: data.featured,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
      endsAt: data.endsAt ? new Date(data.endsAt) : null,
      ...(drop.length
        ? {
            data: sql`(${block.data} - ${`{${drop.join(",")}}`}::text[]) || ${JSON.stringify(put)}::jsonb`,
          }
        : {}),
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
export async function reorderLinks(page: PageRef, orderedIds: string[]) {
  if (orderedIds.length === 0 || !(await getOwnPage(page))) return false;
  const profileId = page.profileId;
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
        notBanned(),
      ),
    )
    .limit(1);
  return row?.id ?? null;
}
