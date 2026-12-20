import "server-only";
import { can } from "@/config/plans";
import { planOf } from "@/server/billing";
import { withoutSecrets } from "@/lib/validation/link-access";
import { BIO_MAX, DISPLAY_NAME_MAX } from "@/lib/validation/profile";
import { readBadges, readExtras } from "@/lib/validation/details";
import { readTheme } from "@/lib/validation/theme";
import { getCurrentProfile } from "@/server/current-page";
import { readLock } from "@/server/page-lock";
import { badgeFacts } from "@/server/profiles";
import { listSavedThemes } from "@/server/themes";
import type { EditorBlock } from "./blocks-editor";

/** Everything the page editor screens need about the page being edited. */
export async function loadEditor(
  user: { id: string; plan?: string | null },
  { themes = false } = {},
) {
  const userId = user.id;
  const [profile, savedThemes, facts] = await Promise.all([
    getCurrentProfile(userId).then((p) => p!),
    themes ? listSavedThemes(userId) : Promise.resolve([]),
    badgeFacts(userId),
  ]);
  const blocks: EditorBlock[] = profile.blocks.map((b) => ({
    id: b.id,
    type: b.type as EditorBlock["type"],
    title: b.title,
    url: b.url ?? "",
    data: withoutSecrets(b.data),
    visible: b.visible,
    featured: b.featured,
    startsAt: b.startsAt?.toISOString() ?? null,
    endsAt: b.endsAt?.toISOString() ?? null,
    flagged: b.safety === "flagged",
  }));
  return {
    profile,
    props: {
      id: profile.id,
      slug: profile.slug,
      extras: readExtras(profile.details),
      /** Whether a page password is set. The password itself never leaves the server. */
      pageLocked: !!readLock(profile.details),
      /** Refract Prism page options: share preview and page password. */
      prismPage: can(planOf(user), "sharePreview"),
      badges: readBadges(profile.badges),
      viewCount: profile.viewCount,
      joinedAt: facts.joinedAt,
      uid: facts.uid,
      team: facts.team,
      /** Bought or was gifted Refract Prism, for its badge. */
      premium: user.plan === "plus",
      published: profile.published,
      lastfmAvailable: !!process.env.LASTFM_API_KEY,
      avatarKey: profile.avatarKey,
      details: { displayName: profile.displayName, bio: profile.bio },
      theme: readTheme(profile.theme),
      savedThemes: savedThemes.map(({ id, name, theme }) => ({ id, name, theme })),
      blocks,
      version: profile.blocks
        .map((b) => `${b.id}:${b.updatedAt.getTime()}:${b.position}`)
        .join("|"),
      limits: { displayName: DISPLAY_NAME_MAX, bio: BIO_MAX },
      /** Has the Refract Prism look and branding options (always, while billing is off). */
      plus: can(planOf(user), "plusLook"),
    },
  };
}

export type EditorData = Awaited<ReturnType<typeof loadEditor>>["props"];
