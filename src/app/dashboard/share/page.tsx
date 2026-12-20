import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Glass } from "@/components/ui/glass";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Your page"
        title="Share"
        description="Your link, a QR code and the card people see when your page is shared."
      />

      <Glass prism as="section" aria-labelledby="link-heading" className="grid gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="link-heading" className="font-medium">
            Your link
          </h2>
          {profile.published ? (
            <span className="inline-flex items-center gap-2 text-sm text-ink-300">
              <span className="size-2 rounded-full bg-success" aria-hidden />
              Live
            </span>
          ) : (
            <span className="text-sm text-ink-300">
              Draft: visitors can&apos;t see it until you publish.
            </span>
          )}
        </div>
        <p className="font-display text-4xl leading-tight tracking-tight break-all sm:text-6xl">
          <span className="text-ink-400">{siteHost}/</span>
          {profile.slug}
        </p>
        <div className="flex flex-wrap gap-2">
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
        </div>
      </Glass>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
        <Glass
          as="section"
          aria-labelledby="qr-heading"
          className="grid content-start gap-5 p-4 sm:p-5"
        >
          <h2 id="qr-heading" className="font-medium">
            QR code
          </h2>
          <QrPanel slug={profile.slug} />
        </Glass>

        <Glass
          as="section"
          aria-labelledby="share-card-heading"
          className="grid content-start gap-4 p-4 sm:p-5"
        >
          <h2 id="share-card-heading" className="font-medium">
            Share card
          </h2>
          <ShareImageSync
            input={input}
            hash={shareImageHash(input)}
            storedHash={storedHash}
            upload={false}
          />
        </Glass>
      </div>

      <Glass as="section" aria-labelledby="places-heading" className="p-4 sm:p-5">
        <h2 id="places-heading" className="font-medium">
          Where to put it
        </h2>
        <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {PLACES.map(([name, where]) => (
            <li key={name} className="grid gap-0.5 border-l border-white/10 pl-3">
              <span className="text-sm text-ink-100">{name}</span>
              <span className="text-sm text-ink-400">{where}</span>
            </li>
          ))}
        </ul>
      </Glass>
    </div>
  );
}
