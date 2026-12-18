import { withoutSecrets } from "@/lib/validation/link-access";
import { BIO_MAX, DISPLAY_NAME_MAX } from "@/lib/validation/profile";
import { readBadges, readExtras } from "@/lib/validation/details";
import { readTheme } from "@/lib/validation/theme";
import { getCurrentProfile } from "@/server/current-page";
import { requireUser } from "@/server/session";
import type { EditorBlock } from "./blocks-editor";
import { shareImageHash } from "@/lib/share-image";
import { getShareImageHash } from "@/server/share-image";
import { listSavedThemes } from "@/server/themes";
import { Editor } from "./editor";
import { PublishToggle } from "./publish-toggle";
import { ShareButton } from "./share-button";

export default async function DashboardPage() {
  const user = await requireUser();
  const [profile, savedThemes] = await Promise.all([
    getCurrentProfile(user.id).then((p) => p!),
    listSavedThemes(user.id),
  ]);
  const shareInput = {
    slug: profile.slug,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarKey: profile.avatarKey,
    theme: readTheme(profile.theme),
  };
  const share = {
    input: shareInput,
    hash: shareImageHash(shareInput),
    storedHash: await getShareImageHash(profile.id),
  };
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
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl tracking-tight">Your page</h1>
          <p className="mt-1 text-sm text-ink-400">
            Edit your page and see it change live. Saved changes go out instantly once published.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ShareButton slug={profile.slug} />
          <PublishToggle published={profile.published} slug={profile.slug} />
        </div>
      </div>
      <Editor
        id={profile.id}
        slug={profile.slug}
        extras={readExtras(profile.details)}
        badges={readBadges(profile.badges)}
        viewCount={profile.viewCount}
        published={profile.published}
        lastfmAvailable={!!process.env.LASTFM_API_KEY}
        avatarKey={profile.avatarKey}
        details={{ displayName: profile.displayName, bio: profile.bio }}
        theme={readTheme(profile.theme)}
        share={share}
        savedThemes={savedThemes.map(({ id, name, theme }) => ({ id, name, theme }))}
        blocks={blocks}
        version={profile.blocks
          .map((b) => `${b.id}:${b.updatedAt.getTime()}:${b.position}`)
          .join("|")}
        limits={{ displayName: DISPLAY_NAME_MAX, bio: BIO_MAX }}
      />
    </div>
  );
}
