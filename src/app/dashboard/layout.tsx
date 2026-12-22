import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BetaTag } from "@/components/beta-tag";
import { GlassIcon } from "@/components/icons/glass-icon";
import { NAV_ICONS, SYMBOL_ICONS } from "@/components/icons/paths";
import { AppShell, type NavGroup } from "@/components/shell/app-shell";
import { Scene } from "@/components/scene";
import { buttonClass } from "@/components/ui/button";
import { isStaff } from "@/lib/roles";
import { readTheme } from "@/lib/validation/theme";
import { shareImageHash } from "@/lib/share-image";
import { getCurrentProfile } from "@/server/current-page";
import { listOwnPages } from "@/server/profiles";
import { unreadSummary } from "@/server/chat";
import { billingActive } from "@/server/billing";
import { requireUser } from "@/server/session";
import { SocialLinks } from "@/components/site/social-links";
import { ChatLiveProvider } from "./messages/live";
import { getShareImageHash } from "@/server/share-image";
import { DiscordPrompt } from "./discord-prompt";
import { ModerationNotices } from "./moderation-notices";
import { PageProvider } from "./page-context";
import { PageSwitcher } from "./page-switcher";
import { DASHBOARD_SEARCH } from "./search-index";
import { ShareImageSync } from "./share-image-sync";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser();
  const [profile, pages] = await Promise.all([getCurrentProfile(user.id), listOwnPages(user.id)]);
  if (!profile) redirect("/onboarding");

  const shareInput = {
    slug: profile.slug,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarKey: profile.avatarKey,
    theme: readTheme(profile.theme),
  };
  const [storedShareHash, unread] = await Promise.all([
    getShareImageHash(profile.id),
    unreadSummary(user.id),
  ]);
  const unreadTotal = unread.chats + unread.requests;

  const groups: NavGroup[] = [
    {
      label: "Your page",
      items: [
        {
          href: "/dashboard",
          label: "Overview",
          icon: <GlassIcon icon={NAV_ICONS.overview} />,
          exact: true,
        },
        {
          href: "/dashboard/profile",
          label: "Profile",
          icon: <GlassIcon icon={NAV_ICONS.profile} />,
        },
        { href: "/dashboard/links", label: "Links", icon: <GlassIcon icon={NAV_ICONS.links} /> },
        {
          href: "/dashboard/appearance",
          label: "Appearance",
          icon: <GlassIcon icon={NAV_ICONS.appearance} />,
        },
        {
          href: "/dashboard/badges",
          label: "Badges",
          icon: <GlassIcon icon={NAV_ICONS.badges} />,
        },
        { href: "/dashboard/share", label: "Share", icon: <GlassIcon icon={NAV_ICONS.share} /> },
      ],
    },
    {
      label: "Social",
      items: [
        {
          href: "/dashboard/messages",
          label: "Messages",
          icon: <GlassIcon icon={SYMBOL_ICONS.chat} />,
          badge:
            unreadTotal > 0 ? (
              <span className="rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums">
                {unreadTotal}
                <span className="sr-only"> unread</span>
              </span>
            ) : undefined,
        },
        {
          href: "/dashboard/analytics",
          label: "Analytics",
          icon: <GlassIcon icon={NAV_ICONS.analytics} />,
        },
        {
          href: "/dashboard/apply",
          label: "Apply",
          icon: <GlassIcon icon={SYMBOL_ICONS.star} />,
        },
      ],
    },
    {
      label: "Account",
      items: [
        {
          href: "/dashboard/pages",
          label: "Pages",
          icon: <GlassIcon icon={NAV_ICONS.pages} />,
          badge: (
            <span className="font-mono text-xs text-ink-400 tabular-nums">
              {pages.length}
              <span className="sr-only"> pages</span>
            </span>
          ),
        },
        ...(billingActive()
          ? [
              {
                href: "/dashboard/billing",
                label: "Billing",
                icon: <GlassIcon icon={SYMBOL_ICONS.coins} />,
              },
            ]
          : []),
        {
          href: "/dashboard/settings",
          label: "Settings",
          icon: <GlassIcon icon={NAV_ICONS.settings} />,
        },
        ...(isStaff(user.role)
          ? [{ href: "/admin", label: "Admin", icon: <GlassIcon icon={NAV_ICONS.admin} /> }]
          : []),
      ],
    },
  ];

  return (
    <>
      <Scene className="opacity-50" />
      <AppShell
        navLabel="Dashboard"
        homeHref="/dashboard"
        tag={<BetaTag />}
        groups={groups}
        search={
          isStaff(user.role)
            ? [
                ...DASHBOARD_SEARCH,
                {
                  title: "Admin console",
                  screen: "Admin",
                  href: "/admin",
                  keywords: ["moderation", "reports", "users"],
                },
              ]
            : DASHBOARD_SEARCH
        }
        top={
          <PageSwitcher
            current={profile.id}
            pages={pages.map((p) => ({
              id: p.id,
              slug: p.slug,
              displayName: p.displayName,
              published: p.published,
              avatarKey: p.avatarKey,
            }))}
          />
        }
        bottom={
          <div className="grid gap-2">
            <Link
              href={`/${profile.slug}`}
              target="_blank"
              className={buttonClass({ size: "sm" }, "w-full")}
            >
              View page
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2 pl-1">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-300">
                @{user.username}
              </span>
              <SignOutButton />
            </div>
            <SocialLinks size="sm" className="pl-0.5" />
          </div>
        }
        mobileTitle={
          <Link
            href={`/${profile.slug}`}
            target="_blank"
            className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-mono text-xs text-ink-300 hover:bg-white/[0.06] hover:text-ink-100"
          >
            <span className="truncate">@{profile.slug}</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            <span className="sr-only">View page (opens in a new tab)</span>
          </Link>
        }
      >
        <main
          id="main"
          className="mx-auto grid w-full max-w-[80rem] flex-1 grid-cols-[minmax(0,1fr)] content-start px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
        >
          <DiscordPrompt />
          <ModerationNotices userId={user.id} />
          <ChatLiveProvider>
            <PageProvider key={profile.id} id={profile.id}>
              {/* Keeps the share card in step with whatever was last saved, on every screen. */}
              <ShareImageSync
                input={shareInput}
                hash={shareImageHash(shareInput)}
                storedHash={storedShareHash}
                display={false}
              />
              {children}
            </PageProvider>
          </ChatLiveProvider>
        </main>
      </AppShell>
    </>
  );
}
