import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCatalogue } from "@/components/profile/badge-catalogue";
import { Glass } from "@/components/ui/glass";
import { ownedBadges } from "@/lib/badges";
import { requireUser } from "@/server/session";
import { loadEditor } from "../editor-data";
import { PageHeader } from "../page-header";
import { BadgeLocker } from "./badge-locker";

export const metadata: Metadata = { title: "Badges" };

export default async function BadgesPage() {
  const user = await requireUser();
  const { props } = await loadEditor(user);
  const owned = ownedBadges({
    team: props.team,
    granted: props.badges,
    extras: props.extras,
    viewCount: props.viewCount,
    joinedAt: props.joinedAt,
    premium: props.premium,
  });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Your page"
        title="Badges"
        description="Badges show next to your name. Equip the ones you want visitors to see."
      />
      <p className="-mt-2 text-sm text-ink-300">
        Want the Verified check?{" "}
        <Link href="/dashboard/apply" className="text-ink-100 underline underline-offset-2">
          Apply for verification
        </Link>
        .
      </p>
      <BadgeLocker owned={owned} hidden={props.extras.hiddenBadges} />
      <Glass as="section" aria-labelledby="all-badges" className="p-4 sm:p-5">
        <h2 id="all-badges" className="font-medium">
          All badges
        </h2>
        <p className="mt-1 mb-6 text-sm text-ink-400">
          Every badge on Refract, what it means and how to get it. Also on the public{" "}
          <Link href="/badges" className="text-ink-200 underline underline-offset-2">
            badges page
          </Link>
          .
        </p>
        <BadgeCatalogue owned={owned} headingLevel={3} />
      </Glass>
    </div>
  );
}
