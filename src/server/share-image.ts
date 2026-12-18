import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profile } from "@/db/schema";
import { kv } from "./kv";

/*
 * Share cards live next to media in the MEDIA namespace, one per page, under keys that can't
 * collide with uploads (those start with a kind and a UUID).
 */
const imageKey = (profileId: string) => `og-${profileId}.jpg`;
const hashKey = (profileId: string) => `og-${profileId}.hash`;
const ID = /^[0-9a-f-]{36}$/;

export async function getShareImage(profileId: string) {
  if (!ID.test(profileId)) return null;
  return (await kv("MEDIA")).get(imageKey(profileId), "arrayBuffer");
}

export async function getShareImageHash(profileId: string) {
  if (!ID.test(profileId)) return null;
  return (await kv("MEDIA")).get(hashKey(profileId), "text");
}

export async function putShareImage(profileId: string, bytes: Uint8Array, hash: string) {
  if (!ID.test(profileId)) throw new Error("Invalid profile id");
  const store = await kv("MEDIA");
  await store.put(imageKey(profileId), bytes);
  await store.put(hashKey(profileId), hash);
}

/** Removes one page's card, when the page is deleted. */
export async function deleteShareImage(profileId: string) {
  const store = await kv("MEDIA");
  await Promise.all([store.delete(imageKey(profileId)), store.delete(hashKey(profileId))]);
}

/** Removes the cards of every page the user owns, before the account is deleted. */
export async function deleteShareImages(userId: string) {
  const pages = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(eq(profile.userId, userId));
  const store = await kv("MEDIA");
  await Promise.all(
    pages.flatMap((p) => [store.delete(imageKey(p.id)), store.delete(hashKey(p.id))]),
  );
}
