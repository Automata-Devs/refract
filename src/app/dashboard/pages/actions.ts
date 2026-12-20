"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { limit } from "@/config/plans";
import { planOf } from "@/server/billing";
import { lengthProblem } from "@/server/usernames";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { idSchema, profileDetailsSchema } from "@/lib/validation/profile";
import { usernameSchema } from "@/lib/validation/username";
import { audit } from "@/server/audit";
import { setCurrentPage } from "@/server/current-page";
import { collectUnusedMedia } from "@/server/media";
import * as profiles from "@/server/profiles";
import { screen } from "@/server/automod";
import { requireUser } from "@/server/session";
import { deleteShareImage } from "@/server/share-image";

const newPageSchema = z.object({
  slug: usernameSchema,
  displayName: profileDetailsSchema.shape.displayName,
});

export async function createPage(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = newPageSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const tooLong = lengthProblem(parsed.data.slug, user);
  if (tooLong) return { ok: false, error: tooLong, fields: { slug: tooLong } };
  const blocked = await screen(user, parsed.data, {}, "new page");
  if (blocked) return blocked;
  const max = limit(planOf(user), "profiles");
  const res = await profiles.createPage(user.id, parsed.data, max);
  if (!res.ok)
    return { ok: false, error: res.error, fields: res.field ? { slug: res.error } : undefined };
  await audit(user.id, "page.create", { type: "profile", id: res.id }, { slug: parsed.data.slug });
  await setCurrentPage(res.id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

/** Makes one of the user's pages the one the dashboard edits. */
export async function switchPage(id: unknown, to: unknown = "/dashboard") {
  const user = await requireUser();
  const pageId = idSchema.safeParse(id);
  if (pageId.success && (await profiles.getOwnPage({ userId: user.id, profileId: pageId.data }))) {
    await setCurrentPage(pageId.data);
  }
  // Stay on the same screen, but only ever redirect within the dashboard.
  const target = typeof to === "string" && /^\/dashboard(\/[a-z-]+)?$/.test(to) ? to : "/dashboard";
  revalidatePath("/dashboard", "layout");
  redirect(target);
}

export async function deletePage(id: unknown, confirm: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const pageId = idSchema.safeParse(id);
  const page = pageId.success
    ? await profiles.getOwnPage({ userId: user.id, profileId: pageId.data })
    : null;
  if (!page) return { ok: false, error: "That page no longer exists." };
  if (page.slug === user.username) {
    return { ok: false, error: "Your username page stays while you have an account." };
  }
  if (typeof confirm !== "string" || confirm.trim().toLowerCase() !== page.slug) {
    const error = `Type ${page.slug} to confirm`;
    return { ok: false, error, fields: { confirm: error } };
  }
  const slug = await profiles.deletePage({ userId: user.id, profileId: page.id });
  if (!slug) return { ok: false, error: "You can't delete your only page." };
  await audit(user.id, "page.delete", { type: "profile", id: page.id }, { slug });
  after(async () => {
    await deleteShareImage(page.id).catch(() => undefined);
    await collectUnusedMedia(user.id);
  });
  revalidatePath(`/${slug}`);
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: `@${slug} was deleted.` };
}
