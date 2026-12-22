import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { shareImageHash } from "@/lib/share-image";
import { readTheme } from "@/lib/validation/theme";
import { getCurrentProfile } from "@/server/current-page";
import { requireUser } from "@/server/session";
import { getShareImageHash } from "@/server/share-image";
import { CopyLink } from "../copy-link";
import { PageHeader } from "../page-header";
import { ShareImageSync } from "../share-image-sync";
import { QrPanel } from "./qr-panel";
import { siteHost } from "@/config/site";

export const metadata: Metadata = { title: "Share" };

const PLACES = [
  ["Instagram", "As a link in your bio"],
  ["TikTok", "The website field on your profile"],
  ["YouTube", "Your channel links and video descriptions"],
  ["Twitch", "Your About panels and social links"],
  ["X", "The website field on your profile"],
  ["Discord", "Your About me, or a pinned message in your server"],
] as const;

export default async function SharePage() {
  const user = await requireUser();
  const profile = (await getCurrentProfile(user.id))!;
  const input = {
    slug: profile.slug,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarKey: profile.avatarKey,
    theme: readTheme(profile.theme),
  };
  const storedHash = await getShareImageHash(profile.id);

  return (
    <div className="grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-12">
      <section aria-labelledby="link-heading" className="grid gap-5">
        <PageHeader
          title="Share"
          description="Your link, a QR code and the card people see when your page is shared."
        />
        <h2 id="link-heading" className="sr-only">
          Your link
        </h2>
        <p className="font-display text-4xl leading-tight tracking-tight break-all sm:text-6xl">
          <span className="text-ink-400">{siteHost}/</span>
          {profile.slug}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <CopyLink slug={profile.slug} variant="primary" />
          <Link
            href={`/${profile.slug}`}
            target="_blank"
            className={buttonClass({ variant: "glass", size: "sm" })}
          >
            Open
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </Link>
          {profile.published ? null : (
            <span className="text-sm text-ink-300 sm:ml-2">
              Draft: visitors can&apos;t see it until you publish.
            </span>
          )}
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 border-t border-white/[0.08] pt-8 lg:grid-cols-2">
        <section aria-labelledby="qr-heading" className="grid content-start gap-4">
          <h2 id="qr-heading" className="text-lg font-medium">
            QR code
          </h2>
          <QrPanel slug={profile.slug} />
        </section>
        <section aria-labelledby="share-card-heading" className="grid content-start gap-4">
          <h2 id="share-card-heading" className="text-lg font-medium">
            Share card
          </h2>
          <ShareImageSync
            input={input}
            hash={shareImageHash(input)}
            storedHash={storedHash}
            upload={false}
          />
        </section>
      </div>

      <section aria-labelledby="places-heading" className="border-t border-white/[0.08] pt-8">
        <h2 id="places-heading" className="text-lg font-medium">
          Where to put it
        </h2>
        <dl className="mt-3 grid gap-x-12 sm:grid-cols-2">
          {PLACES.map(([name, where]) => (
            <div
              key={name}
              className="flex items-baseline gap-4 border-b border-white/[0.07] py-3 text-sm"
            >
              <dt className="w-20 shrink-0 text-ink-100">{name}</dt>
              <dd className="text-ink-300">{where}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
