import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeArt } from "@/components/profile/badges";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import {
  APPLICATION_LABELS,
  APPLICATION_SLUGS,
  type ApplicationKind,
} from "@/lib/validation/applications";
import { applicantView } from "@/server/applications";
import { requireUser } from "@/server/session";
import { PageHeader } from "../../page-header";
import { ApplicationForm } from "../application-form";

const KIND_OF = Object.fromEntries(
  Object.entries(APPLICATION_SLUGS).map(([k, slug]) => [slug, k as ApplicationKind]),
) as Record<string, ApplicationKind>;

const INTRO: Record<ApplicationKind, string> = {
  verified: "Tell us who you are and where people know you from. We check every account you list.",
  verifiedorg:
    "Tell us about the organization and how we can confirm it's real and that you represent it.",
  staff:
    "Moderators handle reports; support answers messages. Both are volunteer roles for now, with a badge and our thanks.",
};

export async function generateMetadata({
  params,
}: PageProps<"/dashboard/apply/[kind]">): Promise<Metadata> {
  const kind = KIND_OF[(await params).kind];
  return { title: kind ? `Apply: ${APPLICATION_LABELS[kind]}` : "Apply" };
}

export default async function ApplyFormPage({ params }: PageProps<"/dashboard/apply/[kind]">) {
  const kind = KIND_OF[(await params).kind];
  if (!kind) notFound();
  const me = await requireUser();
  const { eligibility } = await applicantView(me.id);
  const e = eligibility[kind];
  return (
    <div className="grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div>
        <Link href="/dashboard/apply" className="text-sm text-ink-400 hover:text-ink-100">
          ← Apply
        </Link>
      </div>
      <PageHeader
        eyebrow="Application"
        title={
          <span className="flex items-center gap-3">
            <BadgeArt badge={kind === "staff" ? "moderator" : kind} className="size-9" />
            {APPLICATION_LABELS[kind]}
          </span>
        }
        description={INTRO[kind]}
      />
      <Glass className="p-5 sm:p-6">
        {e.open ? (
          <ApplicationForm kind={kind} pages={e.pages} />
        ) : (
          <div className="grid justify-items-start gap-3">
            <p className="text-ink-200">{e.reason}</p>
            <Link href="/dashboard/apply" className={buttonClass({ variant: "glass", size: "sm" })}>
              Back to applications
            </Link>
          </div>
        )}
      </Glass>
    </div>
  );
}
