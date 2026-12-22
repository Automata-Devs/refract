import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadEditor } from "@/app/dashboard/editor-data";
import { PageProvider } from "@/app/dashboard/page-context";
import { shareImageHash } from "@/lib/share-image";
import { getCurrentProfile } from "@/server/current-page";
import { getShareImageHash } from "@/server/share-image";
import { requireUser } from "@/server/session";
import { Setup } from "./setup";

export const metadata: Metadata = { title: "Set up your page", robots: { index: false } };

/** The first few minutes: name, links, a look, publish. Everything saves on the way. */
export default async function SetupPage({ searchParams }: PageProps<"/onboarding/setup">) {
  const user = await requireUser();
  if (!(await getCurrentProfile(user.id))) redirect("/onboarding");
  const [{ profile, props }, { step }] = await Promise.all([loadEditor(user), searchParams]);
  // Done already. The last step stays, because that's where publishing happens.
  if (profile.suspendedAt || (props.published && step !== "4")) redirect("/dashboard");
  const card = {
    slug: profile.slug,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarKey: profile.avatarKey,
    theme: props.theme,
  };
  return (
    <PageProvider id={profile.id}>
      <Setup
        page={props}
        card={{
          input: card,
          hash: shareImageHash(card),
          storedHash: await getShareImageHash(profile.id),
        }}
      />
    </PageProvider>
  );
}
