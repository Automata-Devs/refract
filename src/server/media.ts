import "server-only";
import { and, eq, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, block, profile, savedTheme } from "@/db/schema";
import { MEDIA_KEY, type MediaFormat, type MediaKind } from "@/lib/media";
import { kv } from "./kv";

/*
 * Media live in the MEDIA KV namespace (max 25 MiB a value, so every kind's limit is below that).
 * Who uploaded what is recorded in the audit log ("media.upload" / "avatar.upload"), which gives
 * ownership checks and clean-up without a table of its own.
 */

export const newMediaKey = (kind: MediaKind, format: MediaFormat) =>
  `${kind}-${crypto.randomUUID()}.${format}`;
export const newAvatarKey = (type: "webp" | "jpeg") =>
  newMediaKey("av", type === "jpeg" ? "jpg" : "webp");

const store = () => kv("MEDIA");
const UPLOAD_ACTIONS = ["media.upload", "avatar.upload"];

export async function getMedia(key: string) {
  if (!MEDIA_KEY.test(key)) return null;
  return (await store()).get(key, "arrayBuffer");
}

export async function putMedia(key: string, bytes: Uint8Array) {
  if (!MEDIA_KEY.test(key)) throw new Error("Invalid media key");
  await (await store()).put(key, bytes);
}

/** Best effort: a leftover object is harmless, a failed account deletion is not. */
export async function deleteMedia(key: string | null | undefined) {
  if (!key || !MEDIA_KEY.test(key)) return;
  try {
    await (await store()).delete(key);
  } catch (error) {
    console.error("media delete failed", error);
  }
}

/** Every media key mentioned in a value (theme, block data), wherever it's nested. */
export function keysIn(value: unknown): string[] {
  const text = JSON.stringify(value ?? null);
  return [...text.matchAll(/"((?:av|bg|bn|au|cu|im)-[0-9a-f-]{36}\.[a-z0-9]{3,4})"/g)]
    .map((m) => m[1])
    .filter((k) => MEDIA_KEY.test(k));
}

/** Keys this user uploaded (and hasn't had cleaned up), optionally only older ones. */
async function uploadedBy(userId: string, olderThan?: Date) {
  const rows = await db()
    .select({ key: auditLog.targetId, action: auditLog.action })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, userId),
        inArray(auditLog.action, [...UPLOAD_ACTIONS, "media.delete"]),
        olderThan ? lt(auditLog.createdAt, olderThan) : undefined,
      ),
    );
  const deleted = new Set(rows.filter((r) => r.action === "media.delete").map((r) => r.key));
  return new Set(
    rows
      .filter((r) => r.action !== "media.delete" && r.key && !deleted.has(r.key))
      .map((r) => r.key!),
  );
}

/** True if every key was uploaded by this user. Stops pages pointing at other people's files. */
export async function ownsMedia(userId: string, keys: string[]) {
  if (keys.length === 0) return true;
  const mine = await uploadedBy(userId);
  return keys.every((k) => mine.has(k));
}

/** Keys the user's pages currently show. */
export async function referencedMedia(userId: string) {
  const profiles = await db()
    .select({
      id: profile.id,
      avatarKey: profile.avatarKey,
      bannerKey: profile.bannerKey,
      theme: profile.theme,
    })
    .from(profile)
    .where(eq(profile.userId, userId));
  const ids = profiles.map((p) => p.id);
  const [blocks, themes] = await Promise.all([
    ids.length
      ? db().select({ data: block.data }).from(block).where(inArray(block.profileId, ids))
      : [],
    // Saved themes keep their files too, so applying one later still works.
    db().select({ theme: savedTheme.theme }).from(savedTheme).where(eq(savedTheme.userId, userId)),
  ]);
  return new Set(
    [
      ...profiles.flatMap((p) => [p.avatarKey, p.bannerKey, ...keysIn(p.theme)]),
      ...blocks.flatMap((b) => keysIn(b.data)),
      ...themes.flatMap((t) => keysIn(t.theme)),
    ].filter((k): k is string => !!k),
  );
}

/**
 * Deletes the user's uploads that no page uses any more. Recent uploads are kept for a while,
 * since an unsaved draft in the editor may still be about to use them.
 */
export async function collectUnusedMedia(userId: string, graceMs = 6 * 3_600_000) {
  const [old, used] = await Promise.all([
    uploadedBy(userId, new Date(Date.now() - graceMs)),
    referencedMedia(userId),
  ]);
  const unused = [...old].filter((k) => !used.has(k));
  if (unused.length === 0) return 0;
  await Promise.all(unused.map(deleteMedia));
  await db()
    .insert(auditLog)
    .values(
      unused.map((k) => ({
        actorId: userId,
        action: "media.delete",
        targetType: "media",
        targetId: k,
      })),
    );
  return unused.length;
}

/** Everything to remove when the account is deleted: uploads plus anything still shown. */
export async function mediaKeysOf(userId: string) {
  const [uploaded, used] = await Promise.all([uploadedBy(userId), referencedMedia(userId)]);
  // Only delete referenced keys the user uploaded themselves (or older avatars from before
  // uploads were logged), never someone else's file.
  const own = [...used].filter((k) => uploaded.has(k) || k.startsWith("av-"));
  return [...new Set([...uploaded, ...own])];
}
