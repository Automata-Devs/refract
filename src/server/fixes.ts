import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profile, user, type ModContent, type ModEvidence } from "@/db/schema";
import { FIXES, type FixAction } from "@/lib/moderation";
import { isOwner } from "@/lib/roles";
import type { Theme } from "@/lib/validation/theme";
import { usernameSchema } from "@/lib/validation/username";
import type { ReportReason } from "@/lib/validation/report";
import { EnforcementError, issueAction } from "./enforcement";
import { isSlugTaken } from "./profiles";

/*
 * Fixes to one part of someone's profile: a new username, a reset display name, a blank bio, or
 * an avatar, banner or background taken down. Staff do them from the console and auto-mod does
 * them when the AI is sure a name or bio breaks the rules. Each is a `note` the person has to read
 * (no strike), which they can appeal, and a review or appeal puts the old value back.
 */

const DEFAULT_BACKGROUND: Theme["background"] = { type: "scene", scene: "aurora" };

/** The page a fix applies to: the one named, else their username page, else their first. */
async function pageOf(userId: string, username: string | null, profileId?: string | null) {
  const rows = await db()
    .select({
      id: profile.id,
      slug: profile.slug,
      displayName: profile.displayName,
      bio: profile.bio,
      avatarKey: profile.avatarKey,
      bannerKey: profile.bannerKey,
      theme: profile.theme,
    })
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt));
  return (
    rows.find((r) => r.id === profileId) ??
    rows.find((r) => username && r.slug.toLowerCase() === username.toLowerCase()) ??
    rows[0] ??
    null
  );
}

/** A neutral name nobody has: user_ and six random characters. */
async function placeholderName() {
  for (;;) {
    const name = `user_${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
    if (!(await isSlugTaken(name))) return name;
  }
}

/** Sets a username and moves their username page to it. */
export async function setUsername(userId: string, from: string | null, to: string) {
  await db().batch([
    db().update(user).set({ username: to, displayUsername: to }).where(eq(user.id, userId)),
    db()
      .update(profile)
      .set({ slug: to })
      .where(
        and(
          eq(profile.userId, userId),
          sql`lower(${profile.slug}) = ${(from ?? "").toLowerCase()}`,
        ),
      ),
  ]);
}

export type FixInput = {
  userId: string;
  action: FixAction;
  /** Staff's replacement for a username or display name; empty uses the neutral default. */
  value?: string;
  rule?: ReportReason;
  /** The statement of reasons the person reads. */
  reason: string;
  source: "auto" | "staff";
  createdBy?: string | null;
  reportId?: string | null;
  profileId?: string | null;
  /** Auto-mod only fixes what it checked: if the field changed since, it leaves it alone. */
  expect?: string;
};

/** Applies a fix and records it. Returns the action's id, or null when there was nothing to fix. */
export async function applyFix(input: FixInput): Promise<string | null> {
  const [u] = await db()
    .select({ username: user.username, role: user.role })
    .from(user)
    .where(eq(user.id, input.userId));
  if (!u) throw new EnforcementError("That account no longer exists.");
  // Checked before anything changes: the owner's record can't hold actions.
  if (isOwner(u.role)) throw new EnforcementError("The owner's account can't be actioned.");
  const page = await pageOf(input.userId, u.username, input.profileId);
  const value = input.value?.trim() ?? "";
  let before: string | null = null;
  let after: string | null = null;
  const evidence: ModEvidence[] = [];

  switch (input.action) {
    case "reset_username": {
      before = u.username;
      if (input.expect !== undefined && before !== input.expect) return null;
      if (value) {
        const parsed = usernameSchema.safeParse(value);
        if (!parsed.success)
          throw new EnforcementError(parsed.error.issues[0]?.message ?? "Invalid username.");
        if (parsed.data !== before && (await isSlugTaken(parsed.data)))
          throw new EnforcementError("That username is taken.");
        after = parsed.data;
      } else after = await placeholderName();
      if (after === before) return null;
      await setUsername(input.userId, before, after);
      evidence.push({ label: "Your username was", text: before ?? "" });
      break;
    }
    case "reset_display_name": {
      if (!page) throw new EnforcementError("They don't have a page yet.");
      before = page.displayName;
      if (input.expect !== undefined && before !== input.expect) return null;
      after = value.slice(0, 64) || u.username || "user";
      if (after === before) return null;
      await db().update(profile).set({ displayName: after }).where(eq(profile.id, page.id));
      evidence.push({ label: "Your display name was", text: before });
      break;
    }
    case "blank_bio": {
      if (!page) throw new EnforcementError("They don't have a page yet.");
      before = page.bio;
      if (input.expect !== undefined && before !== input.expect) return null;
      if (!before) return null;
      after = "";
      await db().update(profile).set({ bio: "" }).where(eq(profile.id, page.id));
      evidence.push({ label: "Your bio was", text: before });
      break;
    }
    case "remove_avatar":
    case "remove_banner": {
      if (!page) throw new EnforcementError("They don't have a page yet.");
      const avatar = input.action === "remove_avatar";
      before = avatar ? page.avatarKey : page.bannerKey;
      if (!before) throw new EnforcementError(`They have no ${avatar ? "avatar" : "banner"}.`);
      // The file stays in storage so an appeal can put it back. Take it down for good in Media.
      await db()
        .update(profile)
        .set(avatar ? { avatarKey: null } : { bannerKey: null })
        .where(eq(profile.id, page.id));
      break;
    }
    case "remove_background": {
      if (!page) throw new EnforcementError("They don't have a page yet.");
      if (page.theme.background.type !== "media")
        throw new EnforcementError("Their background isn't an upload.");
      before = JSON.stringify(page.theme.background);
      after = JSON.stringify(DEFAULT_BACKGROUND);
      await db()
        .update(profile)
        .set({ theme: { ...page.theme, background: DEFAULT_BACKGROUND } })
        .where(eq(profile.id, page.id));
      break;
    }
  }

  const def = FIXES[input.action];
  const id = await issueAction({
    userId: input.userId,
    action: "note",
    notice: true,
    rule: input.rule ?? def.rule,
    reason: input.reason,
    evidence,
    content: { profileId: page?.id, fix: { action: input.action, before, after } },
    source: input.source,
    createdBy: input.createdBy ?? null,
    reportId: input.reportId ?? null,
  });
  return id;
}

/** Puts a fixed field back, unless it was changed again since (or the old name was taken). */
export async function undoFix(userId: string, c: ModContent) {
  const fix = c.fix;
  if (!fix) return;
  if (fix.action === "reset_username") {
    const [u] = await db()
      .select({ username: user.username })
      .from(user)
      .where(eq(user.id, userId));
    if (!u || u.username !== fix.after || !fix.before) return;
    if (await isSlugTaken(fix.before)) return;
    await setUsername(userId, fix.after, fix.before);
    return;
  }
  if (!c.profileId) return;
  const [p] = await db().select().from(profile).where(eq(profile.id, c.profileId));
  if (!p) return;
  const set: Partial<typeof profile.$inferInsert> = {};
  if (fix.action === "reset_display_name" && p.displayName === fix.after && fix.before)
    set.displayName = fix.before;
  if (fix.action === "blank_bio" && p.bio === "" && fix.before) set.bio = fix.before;
  if (fix.action === "remove_avatar" && !p.avatarKey && fix.before) set.avatarKey = fix.before;
  if (fix.action === "remove_banner" && !p.bannerKey && fix.before) set.bannerKey = fix.before;
  if (
    fix.action === "remove_background" &&
    fix.before &&
    JSON.stringify(p.theme.background) === fix.after
  )
    set.theme = { ...p.theme, background: JSON.parse(fix.before) as Theme["background"] };
  if (Object.keys(set).length) await db().update(profile).set(set).where(eq(profile.id, p.id));
}

/**
 * Puts a fix back after it was undone (a reopened appeal). Only when the field still holds the old
 * value, so nothing the person changed since is overwritten.
 */
export async function redoFix(userId: string, c: ModContent) {
  const fix = c.fix;
  if (!fix) return;
  if (fix.action === "reset_username") {
    const [u] = await db()
      .select({ username: user.username })
      .from(user)
      .where(eq(user.id, userId));
    if (!u || u.username !== fix.before || !fix.after) return;
    if (await isSlugTaken(fix.after)) return;
    await setUsername(userId, fix.before, fix.after);
    return;
  }
  if (!c.profileId) return;
  const [p] = await db().select().from(profile).where(eq(profile.id, c.profileId));
  if (!p) return;
  const set: Partial<typeof profile.$inferInsert> = {};
  if (fix.action === "reset_display_name" && p.displayName === fix.before && fix.after)
    set.displayName = fix.after;
  if (fix.action === "blank_bio" && p.bio === fix.before) set.bio = "";
  if (fix.action === "remove_avatar" && p.avatarKey === fix.before) set.avatarKey = null;
  if (fix.action === "remove_banner" && p.bannerKey === fix.before) set.bannerKey = null;
  if (
    fix.action === "remove_background" &&
    fix.before &&
    JSON.stringify(p.theme.background) === fix.before &&
    fix.after
  )
    set.theme = { ...p.theme, background: JSON.parse(fix.after) as Theme["background"] };
  if (Object.keys(set).length) await db().update(profile).set(set).where(eq(profile.id, p.id));
}
