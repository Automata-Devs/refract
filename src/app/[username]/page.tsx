import type { Metadata } from "next";
import { cn } from "@/lib/cn";
import { Geist } from "next/font/google";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/cookie-consent";
import { Lock } from "lucide-react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { Logo } from "@/components/logo";
import { bleedsToEdge, ProfileView } from "@/components/profile/profile-view";
import { EnterGate } from "@/components/profile/enter-gate";
import { SensitiveGate } from "@/components/profile/sensitive-gate";
import { MessageButton } from "@/components/profile/message-button";
import { SharePage } from "@/components/profile/share-page";
import { SocialLinks } from "@/components/site/social-links";
import { ViewBeacon } from "@/components/profile/view-beacon";
import { ProfileBackground } from "@/components/profile/profile-background";
import { ProfileEffects } from "@/components/profile/profile-effects";
import { site } from "@/config/site";
import { isVideo, mediaUrl } from "@/lib/media";
import { SHARE_IMAGE, shareImageHash } from "@/lib/share-image";
import { themeVars } from "@/lib/themes";
import { readTheme } from "@/lib/validation/theme";
import { usernameSchema } from "@/lib/validation/username";
import { refreshStaleCards } from "@/server/cards";
import { getPageLock, lockCookie, unlocked } from "@/server/page-lock";
import { getPublicProfile } from "@/server/profiles";
import { humanCheckKey } from "@/server/turnstile";
import { UnlockPageForm } from "./unlock/unlock-page-form";

// The default font of members' pages. Called here as well as in the root layout so it's preloaded
// on these pages only; the rest of the site doesn't use it.
const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const load = cache(async (raw: string) => {
  const slug = usernameSchema.safeParse(decodeURIComponent(raw));
  return slug.success ? getPublicProfile(slug.data) : null;
});

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const p = await load((await params).username);
  if (!p) return { title: "Page not found", robots: { index: false } };
  const x = p.extras;
  const theme = readTheme(p.theme);
  // A locked page shares nothing but its name: no bio, no picture of what's behind the lock.
  const locked = p.locked;
  const name = x.shareTitle || p.displayName;
  const description = locked
    ? `${p.displayName} on ${site.name}. This page needs a password.`
    : x.shareText || p.bio || `${p.displayName} on ${site.name}`;
  const own =
    locked || x.shareImage === "card"
      ? null
      : x.shareImage === "banner"
        ? theme.banner && !isVideo(theme.banner.key)
          ? theme.banner.key
          : null
        : p.avatarKey && !isVideo(p.avatarKey)
          ? p.avatarKey
          : null;
  const image = own
    ? { url: mediaUrl(own), alt: name }
    : locked
      ? { url: "/og.jpg", width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: site.name }
      : {
          url: `/${p.slug}/share.jpg?v=${shareImageHash({ ...p, theme })}`,
          width: SHARE_IMAGE.width,
          height: SHARE_IMAGE.height,
          alt: `${p.displayName} on ${site.name}`,
        };
  return {
    title: x.shareTitle || `${p.displayName} (@${p.slug})`,
    description,
    alternates: { canonical: `/${p.slug}` },
    // The owner asked search engines to leave it out, or it's behind a password.
    ...(x.hideFromSearch || locked ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: "profile",
      title: name,
      description,
      url: `/${p.slug}`,
      username: p.slug,
      images: [image],
    },
    twitter: {
      card: own === p.avatarKey && own ? "summary" : "summary_large_image",
      title: name,
      description,
      images: [image],
    },
    // Lets SafeSearch and similar filters know the owner marked the page as adult content.
    ...(p.extras.sensitive ? { other: { rating: "adult" } } : {}),
  };
}

export default async function PublicProfile({ params }: PageProps<"/[username]">) {
  const p = await load((await params).username);
  if (!p) notFound();
  const theme = readTheme(p.theme);
  if (p.locked) {
    const lock = await getPageLock(p.id);
    const cookie = (await cookies()).get(lockCookie(p.id))?.value;
    if (lock && !(await unlocked(p.id, lock, cookie))) {
      return (
        <div style={themeVars(theme)} className={`${geist.variable} flex flex-1 flex-col`}>
          <ProfileBackground theme={theme} />
          <main className="flex flex-1 items-center justify-center px-5 py-16">
            <div className="w-full max-w-sm rounded-(--p-radius) border border-(--p-border) bg-(--p-surface) p-6 text-(--p-text) backdrop-blur-md">
              <Lock className="size-5 text-(--p-muted)" aria-hidden />
              <h1
                style={{ fontFamily: "var(--p-heading)" }}
                className="mt-4 text-2xl leading-tight font-semibold break-words"
              >
                {p.displayName}
              </h1>
              <p className="mt-1.5 mb-6 text-sm text-(--p-muted)">
                This page needs a password. Ask the owner for it.
              </p>
              <UnlockPageForm slug={p.slug} siteKey={humanCheckKey()} />
            </div>
          </main>
        </div>
      );
    }
  }
  if (p.blocks.some((b) => b.type === "card")) {
    after(() => refreshStaleCards(p.blocks).catch((e) => console.error("card refresh", e)));
  }
  const page = (
    <div style={themeVars(theme)} className={`${geist.variable} flex flex-1 flex-col`}>
      <ProfileBackground theme={theme} />
      {theme.motion ? (
        <ProfileEffects
          effects={theme.effects}
          accent={theme.accent}
          cursorUrl={theme.cursor ? mediaUrl(theme.cursor.key) : undefined}
        />
      ) : null}
      <ViewBeacon profileId={p.id} />
      <main
        className={cn(
          "flex flex-1 flex-col items-center justify-center pb-24 sm:px-6 sm:pt-14",
          !bleedsToEdge(theme) && "px-4 pt-12",
        )}
      >
        <ProfileView data={{ ...p, theme }} />
        <footer className="mt-10 flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-2">
            <SharePage title={`${p.displayName} on ${site.name}`} />
            {p.messageTo ? <MessageButton username={p.messageTo} /> : null}
          </div>
          {p.extras.hideBranding ? null : (
            <Link
              href="/"
              className="rounded-full border border-(--p-border) bg-(--p-surface) px-3 py-1.5 opacity-75 backdrop-blur-md transition-opacity hover:opacity-100"
              aria-label={`Made with ${site.name}`}
            >
              <Logo className="text-(--p-text) [&_span]:text-sm [&_svg]:size-5" />
            </Link>
          )}
          <nav
            aria-label="About this page"
            className="flex gap-4 text-xs text-(--p-faint) [&_a]:underline-offset-2 [&_a:hover]:text-(--p-text) [&_a:hover]:underline"
          >
            <Link href={`/contact?profile=${p.slug}`} rel="nofollow">
              Report
            </Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <CookieSettingsButton className="underline-offset-2 hover:text-(--p-text) hover:underline" />
          </nav>
          {p.extras.hideBranding ? null : (
            <SocialLinks
              size="sm"
              itemClassName="border-(--p-border) bg-(--p-surface) text-(--p-faint) backdrop-blur-md hover:text-(--p-text)"
            />
          )}
        </footer>
      </main>
    </div>
  );
  const entered = theme.enter.enabled ? (
    <EnterGate text={theme.enter.text} light={theme.mode === "light"}>
      {page}
    </EnterGate>
  ) : (
    page
  );
  return p.extras.sensitive ? <SensitiveGate slug={p.slug}>{entered}</SensitiveGate> : entered;
}
