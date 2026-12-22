"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, limit } from "@/config/plans";
import { billing } from "@/config/billing";
import { withoutPlus, withoutPlusExtras } from "@/lib/plus";
import { setPageLock } from "@/server/page-lock";
import { planOf } from "@/server/billing";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import {
  embedInputSchema,
  headerInputSchema,
  idSchema,
  linkInputSchema,
  linkSettingsSchema,
  profileDetailsSchema,
  socialInputSchema,
} from "@/lib/validation/profile";
import { cardUrl, parseCardUrl } from "@/lib/cards";
import { contentBlockSchema, toBlockRow } from "@/lib/validation/blocks";
import { profileExtrasSchema } from "@/lib/validation/details";
import { themeSchema } from "@/lib/validation/theme";
import { imageInfo, stripJpegMetadata } from "@/lib/image";
import { SHARE_HASH, SHARE_IMAGE, shareImageHash } from "@/lib/share-image";
import { readTheme } from "@/lib/validation/theme";
import { linkAccessSchema } from "@/lib/validation/link-access";
import { applyLinkAccess } from "@/server/link-access";
import { getShareImageHash, putShareImage } from "@/server/share-image";
import { audit, recentActions } from "@/server/audit";
import {
  collectUnusedMedia,
  deleteMedia,
  keysIn,
  newAvatarKey,
  ownsMedia,
  putMedia,
} from "@/server/media";
import { fetchCardInfo } from "@/server/cards";
import { importFromPage } from "@/server/link-import";
import { IMPORT_MAX, type ImportedLink } from "@/lib/link-import";
import * as profiles from "@/server/profiles";
import { requireUser } from "@/server/session";
import { screen, screenImage } from "@/server/automod";

const IMPORT_READS_PER_HOUR = 20;

async function done(slug?: string): Promise<ActionResult> {
  revalidatePath("/dashboard");
  if (slug) revalidatePath(`/${slug}`);
  return { ok: true };
}

/** After a block-level edit: the block can be on any of the user's pages. */
async function doneFor(userId: string): Promise<ActionResult> {
  revalidatePath("/dashboard");
  for (const p of await profiles.listOwnPages(userId)) revalidatePath(`/${p.slug}`);
  return { ok: true };
}

/** The signed-in user, for block-level edits (a block id already names its page). */
async function owner() {
  const user = await requireUser();
  return { user, plan: planOf(user) };
}

/**
 * The signed-in user and one of their pages, for page-level edits. The client names the page it
 * was opened for, so a page switch in another tab can't redirect its saves.
 */
async function ownerOf(pageId: unknown) {
  const user = await requireUser();
  const id = idSchema.safeParse(pageId);
  const page = id.success
    ? await profiles.getOwnPage({ userId: user.id, profileId: id.data })
    : null;
  if (!page) throw new Error("Page not found");
  return {
    user,
    page: { userId: user.id, profileId: page.id },
    profile: page,
    slug: page.slug,
    plan: planOf(user),
  };
}

export async function saveProfileDetails(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug } = await ownerOf(pageId);
  const parsed = profileDetailsSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  await profiles.updateProfileDetails(page, parsed.data);
  return done(slug);
}

export async function saveExtras(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug } = await ownerOf(pageId);
  const parsed = profileExtrasSchema
    .omit({ hiddenBadges: true, showDiscord: true })
    .safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  // Prism extras from a free account are stored as off, like the look's Prism parts.
  const plus = can(planOf(user), "removeBranding") && can(planOf(user), "sharePreview");
  await profiles.updateExtras(page, plus ? parsed.data : withoutPlusExtras(parsed.data));
  return done(slug);
}

/** Refract Prism: sets the page password, or removes it with null. Saved straight away. */
export async function savePagePassword(pageId: unknown, password: unknown): Promise<ActionResult> {
  const { page, slug, plan } = await ownerOf(pageId);
  if (password === null) {
    await setPageLock(page, null);
    return done(slug);
  }
  if (!can(plan, "pageLock"))
    return { ok: false, error: `Page passwords come with ${billing.name}.` };
  const parsed = z.string().min(4, "Use at least 4 characters").max(128).safeParse(password);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await setPageLock(page, parsed.data);
  return done(slug);
}

/** Which badges are equipped: the page stores the ones taken off. */
export async function saveBadges(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { page, slug } = await ownerOf(pageId);
  const parsed = profileExtrasSchema.pick({ hiddenBadges: true }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  await profiles.updateExtras(page, parsed.data);
  return done(slug);
}

export async function setPublished(pageId: unknown, published: unknown): Promise<ActionResult> {
  const { page, slug } = await ownerOf(pageId);
  await profiles.setPublished(page, z.boolean().parse(published));
  return done(slug);
}

export async function addLink(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const parsed = linkInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  const result = await profiles.addLink(page, parsed.data, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

const importItemSchema = z.object({
  kind: z.enum(["link", "social"]),
  title: z.string(),
  url: z.string(),
});

/** Lists the links on another link-in-bio page. Nothing is saved yet. */
export async function findImportLinks(
  pageId: unknown,
  address: unknown,
): Promise<{ ok: true; links: ImportedLink[] } | { ok: false; error: string }> {
  const { user } = await ownerOf(pageId);
  if ((await recentActions(user.id, "links.import.read", 3_600_000)) >= IMPORT_READS_PER_HOUR) {
    return { ok: false, error: "That's a lot of imports for one hour. Try again later." };
  }
  await audit(user.id, "links.import.read");
  return importFromPage(z.string().max(300).parse(address));
}

/** Adds the links the creator kept from an import, each validated like a hand-made one. */
export async function importLinks(pageId: unknown, items: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const list = z.array(importItemSchema).max(IMPORT_MAX).safeParse(items);
  if (!list.success || !list.data.length) return { ok: false, error: "Pick at least one link." };
  const rows: { type: "link" | "social"; title: string; url: string }[] = [];
  for (const item of list.data) {
    if (item.kind === "social") {
      const v = socialInputSchema.safeParse({ url: item.url });
      if (v.success) rows.push({ type: "social", title: "", url: v.data.url });
    } else {
      const v = linkInputSchema.safeParse({ title: item.title, url: item.url });
      if (v.success) rows.push({ type: "link", ...v.data });
    }
  }
  if (!rows.length) return { ok: false, error: "None of those links can be added." };
  const blocked = await screen(user, rows, { profileId: page.profileId }, "import");
  if (blocked) return { ok: false, error: `One of the links can't be added. ${blocked.error}` };
  const added = await profiles.addImported(page, rows, limit(plan, "blocks"));
  if (!added) {
    return { ok: false, error: `Your plan allows up to ${limit(plan, "blocks")} blocks.` };
  }
  await audit(user.id, "links.import", { type: "profile", id: page.profileId }, { added });
  await done(slug);
  const skipped = list.data.length - added;
  return {
    ok: true,
    message:
      `Added ${added} ${added === 1 ? "item" : "items"}.` +
      (skipped ? ` ${skipped} couldn't be added (invalid, or over your plan's limit).` : ""),
  };
}

export async function addHeader(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const parsed = headerInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  const result = await profiles.addHeader(page, parsed.data, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

export async function addSocial(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const parsed = socialInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  const result = await profiles.addSocial(page, parsed.data, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

export async function addEmbed(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const parsed = embedInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  const result = await profiles.addEmbed(page, parsed.data, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

export async function updateHeader(id: unknown, input: unknown): Promise<ActionResult> {
  const { user } = await owner();
  const parsed = headerInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { blockId: idSchema.parse(id) });
  if (blocked) return blocked;
  await profiles.updateHeader(user.id, idSchema.parse(id), parsed.data);
  return doneFor(user.id);
}

export async function updateLinkSettings(id: unknown, input: unknown): Promise<ActionResult> {
  const { user } = await owner();
  const parsed = linkSettingsSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { blockId: idSchema.parse(id) });
  if (blocked) return blocked;
  if (!(await ownsMedia(user.id, keysIn(parsed.data.look)))) {
    return { ok: false, error: "That picture isn't available. Upload it again." };
  }
  await profiles.updateLinkSettings(user.id, idSchema.parse(id), parsed.data);
  after(() => collectUnusedMedia(user.id));
  return doneFor(user.id);
}

/** Password or 18+ lock, click limit, short link and UTM tags of one link. */
export async function updateLinkAccess(id: unknown, input: unknown): Promise<ActionResult> {
  const { user } = await owner();
  const parsed = linkAccessSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blockId = idSchema.parse(id);
  const blocked = await screen(user, parsed.data, { blockId });
  if (blocked) return blocked;
  const existing = await profiles.getOwnLinkData(user.id, blockId);
  if (!existing) return { ok: false, error: "That link no longer exists." };
  const next = await applyLinkAccess(existing, parsed.data);
  if (!next.ok) return { ok: false, error: next.error, fields: { [next.field]: next.error } };
  if (!(await profiles.setOwnLinkData(user.id, blockId, next.data))) {
    const error = "That short link is taken. Try another.";
    return { ok: false, error, fields: { code: error } };
  }
  return doneFor(user.id);
}

export async function saveTheme(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug } = await ownerOf(pageId);
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "That theme isn't valid. Refresh and try again." };
  // A free account keeps the free parts; Refract Prism ones are left off (the editor says so first).
  const theme = can(planOf(user), "plusLook") ? parsed.data : withoutPlus(parsed.data);
  const blocked = await screen(user, theme, { profileId: page.profileId });
  if (blocked) return blocked;
  if (!(await ownsMedia(user.id, keysIn(theme)))) {
    return { ok: false, error: "One of the files isn't available. Upload it again." };
  }
  await profiles.saveTheme(page, theme);
  after(() => collectUnusedMedia(user.id));
  return done(slug);
}

const AVATAR_MAX_BYTES = 300 * 1024;
const AVATAR_DAILY_LIMIT = 20;

/** Accepts only the small WebP/JPEG the browser produced; anything else is refused before storage. */
export async function uploadAvatar(form: FormData): Promise<ActionResult> {
  const { user, page, slug } = await ownerOf(form.get("page"));
  const file = form.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image" };
  if (file.size > AVATAR_MAX_BYTES) return { ok: false, error: "That image is too large" };
  if ((await recentActions(user.id, "avatar.upload", 86_400_000)) >= AVATAR_DAILY_LIMIT) {
    return { ok: false, error: "You've changed your avatar a lot today. Try again tomorrow." };
  }
  const raw = new Uint8Array(await file.arrayBuffer());
  const info = imageInfo(raw);
  if (!info || info.width > 1024 || info.height > 1024) {
    return { ok: false, error: "That image couldn't be processed. Try a JPG or PNG." };
  }
  const bytes = stripJpegMetadata(raw);
  const key = newAvatarKey(info.type);
  const refused = await screenImage(user, bytes, `image/${info.type}`, {
    profileId: page.profileId,
    mediaKey: key,
  });
  if (refused) return { ok: false, error: refused };
  await putMedia(key, bytes);
  const old = await profiles.setAvatar(page, key);
  await deleteMedia(old);
  await audit(user.id, "avatar.upload", { type: "media", id: key }, { bytes: bytes.length });
  return done(slug);
}

export async function removeAvatar(pageId: unknown): Promise<ActionResult> {
  const { page, slug } = await ownerOf(pageId);
  await deleteMedia(await profiles.setAvatar(page, null));
  return done(slug);
}

export async function updateLink(id: unknown, input: unknown): Promise<ActionResult> {
  const { user } = await owner();
  const parsed = linkInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { blockId: idSchema.parse(id) });
  if (blocked) return blocked;
  if (!(await profiles.updateLink(user.id, idSchema.parse(id), parsed.data))) {
    return { ok: false, error: "This link was disabled by moderation and can't be edited." };
  }
  return doneFor(user.id);
}

export async function setLinkVisible(id: unknown, visible: unknown): Promise<ActionResult> {
  const { user } = await owner();
  await profiles.setLinkVisible(user.id, idSchema.parse(id), z.boolean().parse(visible));
  return doneFor(user.id);
}

export async function deleteLink(id: unknown): Promise<ActionResult> {
  const { user } = await owner();
  await profiles.deleteLink(user.id, idSchema.parse(id));
  after(() => collectUnusedMedia(user.id));
  return doneFor(user.id);
}

/** Cards store what the API said about the repository or server when they were added. */
async function withCardData(row: ReturnType<typeof toBlockRow>) {
  if (row.type !== "card") return row;
  const target = row.url ? parseCardUrl(row.url) : null;
  if (!target) return { error: "Paste a GitHub repository or a Discord invite link" };
  const info = await fetchCardInfo(target);
  if (info === null)
    return {
      error:
        target.provider === "github"
          ? "That repository doesn't exist or isn't public."
          : "That invite has expired or doesn't exist.",
    };
  if (info === undefined)
    return { error: "Couldn't reach GitHub or Discord just now. Try again in a minute." };
  return {
    ...row,
    url: cardUrl(target),
    data: { info, fetchedAt: new Date().toISOString(), gone: false },
  };
}

const MEDIA_GONE = "One of the images isn't available. Upload it again.";

export async function addContentBlock(pageId: unknown, input: unknown): Promise<ActionResult> {
  const { user, page, slug, plan } = await ownerOf(pageId);
  const parsed = contentBlockSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { profileId: page.profileId });
  if (blocked) return blocked;
  if (!(await ownsMedia(user.id, keysIn(parsed.data)))) return { ok: false, error: MEDIA_GONE };
  const row = await withCardData(toBlockRow(parsed.data));
  if ("error" in row) return { ok: false, error: row.error, fields: { url: row.error } };
  const result = await profiles.addContent(page, row, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

export async function updateContentBlock(id: unknown, input: unknown): Promise<ActionResult> {
  const { user } = await owner();
  const parsed = contentBlockSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const blocked = await screen(user, parsed.data, { blockId: idSchema.parse(id) });
  if (blocked) return blocked;
  if (!(await ownsMedia(user.id, keysIn(parsed.data)))) return { ok: false, error: MEDIA_GONE };
  const row = await withCardData(toBlockRow(parsed.data));
  if ("error" in row) return { ok: false, error: row.error, fields: { url: row.error } };
  const ok = await profiles.updateContent(user.id, idSchema.parse(id), row);
  if (!ok) return { ok: false, error: "That block can't be edited. Refresh and try again." };
  after(() => collectUnusedMedia(user.id));
  return doneFor(user.id);
}

export async function reorderLinks(pageId: unknown, ids: unknown): Promise<ActionResult> {
  const { page, slug } = await ownerOf(pageId);
  const parsed = z.array(idSchema).max(500).safeParse(ids);
  if (!parsed.success || !(await profiles.reorderLinks(page, parsed.data))) {
    return { ok: false, error: "Couldn't reorder your links. Refresh and try again." };
  }
  return done(slug);
}

/**
 * Stores the share card the editor drew. Only a card for the page as it is saved now is
 * accepted (the hash must match), which also means one upload per change at most.
 */
export async function uploadShareImage(form: FormData): Promise<ActionResult> {
  const { user, profile: p } = await ownerOf(form.get("page"));
  const file = form.get("image");
  const hash = form.get("hash");
  if (!p || !(file instanceof File) || typeof hash !== "string" || !SHARE_HASH.test(hash)) {
    return { ok: false, error: "Invalid share image" };
  }
  const expected = shareImageHash({
    slug: p.slug,
    displayName: p.displayName,
    bio: p.bio,
    avatarKey: p.avatarKey,
    theme: readTheme(p.theme),
  });
  if (hash !== expected)
    return { ok: false, error: "The page changed. Reload to update the card." };
  if ((await getShareImageHash(p.id)) === hash) return { ok: true };
  if (file.size > SHARE_IMAGE.maxBytes) return { ok: false, error: "Share image too large" };
  const raw = new Uint8Array(await file.arrayBuffer());
  const info = imageInfo(raw);
  if (
    info?.type !== "jpeg" ||
    info.width !== SHARE_IMAGE.width ||
    info.height !== SHARE_IMAGE.height
  ) {
    return { ok: false, error: "Invalid share image" };
  }
  // Drawn by the editor, but nothing proves that: check it like any other upload.
  const clean = stripJpegMetadata(raw);
  const refused = await screenImage(user, new Uint8Array(clean), "image/jpeg", {
    profileId: p.id,
  });
  if (refused) return { ok: false, error: refused };
  await putShareImage(p.id, clean, hash);
  await audit(user.id, "share_image.upload", { type: "profile", id: p.id });
  return { ok: true };
}
