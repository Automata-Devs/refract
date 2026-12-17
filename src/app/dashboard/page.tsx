import { ProfileView } from "@/components/profile/profile-view";
import { BIO_MAX, DISPLAY_NAME_MAX } from "@/lib/validation/profile";
import { getOwnProfile } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { LinkManager } from "./link-manager";
import { ProfileDetailsForm } from "./profile-details-form";
import { PublishToggle } from "./publish-toggle";

export default async function DashboardPage() {
  const user = await requireUser();
  const profile = (await getOwnProfile(user.id))!;
  const liveBlocks = profile.blocks.filter((b) => b.visible);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tracking-tight">Your page</h1>
            <p className="mt-1 text-sm text-ink-400">
              Edit your details and links. Changes go live instantly once published.
            </p>
          </div>
          <PublishToggle published={profile.published} slug={profile.slug} />
        </div>
        <ProfileDetailsForm
          initial={{ displayName: profile.displayName, bio: profile.bio }}
          limits={{ displayName: DISPLAY_NAME_MAX, bio: BIO_MAX }}
        />
        <LinkManager
          version={profile.blocks
            .map((b) => `${b.id}:${b.position}:${b.visible}:${b.updatedAt.getTime()}`)
            .join("|")}
          links={profile.blocks
            .filter((b) => b.type === "link")
            .map((b) => ({ id: b.id, title: b.title, url: b.url ?? "", visible: b.visible }))}
        />
      </div>
      <aside className="hidden lg:block" aria-label="Preview">
        <div className="sticky top-24">
          <p className="mb-3 font-mono text-xs tracking-wider text-ink-500 uppercase">Preview</p>
          <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-[2rem] border border-white/10 bg-ink-950/60 p-3">
            <ProfileView preview data={{ ...profile, blocks: liveBlocks }} />
          </div>
        </div>
      </aside>
    </div>
  );
}
