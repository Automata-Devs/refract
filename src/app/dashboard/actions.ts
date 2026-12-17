"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { limit, type Plan } from "@/config/plans";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { idSchema, linkInputSchema, profileDetailsSchema } from "@/lib/validation/profile";
import * as profiles from "@/server/profiles";
import { requireUser } from "@/server/session";

async function done(slug?: string): Promise<ActionResult> {
  revalidatePath("/dashboard");
  if (slug) revalidatePath(`/${slug}`);
  return { ok: true };
}

async function owner() {
  const user = await requireUser();
  const profile = await profiles.getOwnProfile(user.id);
  if (!profile) throw new Error("Profile not found");
  return { user, slug: profile.slug, plan: (user.plan ?? "free") as Plan };
}

export async function saveProfileDetails(input: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  const parsed = profileDetailsSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  await profiles.updateProfileDetails(user.id, parsed.data);
  return done(slug);
}

export async function setPublished(published: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  await profiles.setPublished(user.id, z.boolean().parse(published));
  return done(slug);
}

export async function addLink(input: unknown): Promise<ActionResult> {
  const { user, slug, plan } = await owner();
  const parsed = linkInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const result = await profiles.addLink(user.id, parsed.data, limit(plan, "blocks"));
  return result.ok ? done(slug) : { ok: false, error: result.error };
}

export async function updateLink(id: unknown, input: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  const parsed = linkInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  await profiles.updateLink(user.id, idSchema.parse(id), parsed.data);
  return done(slug);
}

export async function setLinkVisible(id: unknown, visible: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  await profiles.setLinkVisible(user.id, idSchema.parse(id), z.boolean().parse(visible));
  return done(slug);
}

export async function deleteLink(id: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  await profiles.deleteLink(user.id, idSchema.parse(id));
  return done(slug);
}

export async function reorderLinks(ids: unknown): Promise<ActionResult> {
  const { user, slug } = await owner();
  const parsed = z.array(idSchema).max(500).safeParse(ids);
  if (!parsed.success || !(await profiles.reorderLinks(user.id, parsed.data))) {
    return { ok: false, error: "Couldn't reorder your links. Refresh and try again." };
  }
  return done(slug);
}
