import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GlassIcon } from "@/components/icons/glass-icon";
import { NAV_ICONS, SYMBOL_ICONS } from "@/components/icons/paths";
import { Scene } from "@/components/scene";
import { SocialLinks } from "@/components/site/social-links";
import { AppShell, type NavGroup } from "@/components/shell/app-shell";
import { buttonClass } from "@/components/ui/button";
import type { SearchEntry } from "@/components/shell/search";
import { openReportCount } from "@/server/admin";
import { pendingAppealCount, unreviewedCount } from "@/server/appeals";
import { pendingApplicationCount } from "@/server/applications";
import { waitlistCounts } from "@/server/invites";
import { isAdmin, isModerator, roleLabel } from "@/lib/roles";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

const tag = (
  <span className="rounded-md border border-(--accent)/40 px-1.5 py-0.5 text-[0.6875rem] text-(--accent)">
    Admin
  </span>
);

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const me = await requireStaff();
  const admin = isAdmin(me.role);
  const moderator = isModerator(me.role);
  const [open, waitlist, applications, appeals, unreviewed] = await Promise.all([
    openReportCount({ contactOnly: !moderator }),
    admin ? waitlistCounts() : Promise.resolve({ waiting: 0, invited: 0 }),
    admin ? pendingApplicationCount() : Promise.resolve(0),
    moderator ? pendingAppealCount() : Promise.resolve(0),
    moderator ? unreviewedCount() : Promise.resolve({ all: 0, auto: 0 }),
  ]);
  const pill = (n: number, label: string, loud = true) =>
    n > 0 ? (
      <span
        className={
          loud
            ? "rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums"
            : "rounded-full bg-white/10 px-1.5 text-[0.6875rem] font-semibold text-ink-100 tabular-nums"
        }
      >
        {n}
        <span className="sr-only"> {label}</span>
      </span>
    ) : undefined;

  const groups: NavGroup[] = [
    {
      label: moderator ? "Moderation" : "Support",
      items: [
        ...(moderator
          ? [
              {
                href: "/admin",
                label: "Overview",
                icon: <GlassIcon icon={NAV_ICONS.gauge} />,
                exact: true,
              },
            ]
          : []),
        {
          href: "/admin/reports",
          label: moderator ? "Reports" : "Contact messages",
          icon: <GlassIcon icon={NAV_ICONS.reports} />,
          badge:
            open > 0 ? (
              <span className="rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums">
                {open}
                <span className="sr-only"> open</span>
              </span>
            ) : undefined,
        },
        ...(moderator
          ? [
              {
                href: "/admin/appeals",
                label: "Appeals",
                icon: <GlassIcon icon={SYMBOL_ICONS.heart} />,
                badge: pill(appeals, "waiting"),
              },
              {
                href: "/admin/decisions",
                label: "Decisions",
                icon: <GlassIcon icon={NAV_ICONS.gauge} />,
                badge: pill(
                  unreviewed.auto || unreviewed.all,
                  unreviewed.auto ? "from auto-mod to review" : "to review",
                  unreviewed.auto > 0,
                ),
              },
              {
                href: "/admin/team",
                label: "Team",
                icon: <GlassIcon icon={NAV_ICONS.users} />,
              },
            ]
          : []),
        ...(admin
          ? [
              {
                href: "/admin/applications",
                label: "Applications",
                icon: <GlassIcon icon={SYMBOL_ICONS.briefcase} />,
                badge:
                  applications > 0 ? (
                    <span className="rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums">
                      {applications}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : undefined,
              },
              {
                href: "/admin/ratings",
                label: "Ratings",
                icon: <GlassIcon icon={SYMBOL_ICONS.star} />,
              },
              {
                href: "/admin/audit",
                label: "Audit log",
                icon: <GlassIcon icon={NAV_ICONS.audit} />,
              },
              {
                href: "/admin/discord",
                exact: true,
                label: "Discord bot",
                icon: <GlassIcon icon={SYMBOL_ICONS.chat} />,
              },
              {
                href: "/admin/discord/console",
                label: "Bot console",
                icon: <GlassIcon icon={NAV_ICONS.audit} />,
              },
            ]
          : []),
      ],
    },
    ...(moderator
      ? [
          {
            label: "Directory",
            items: [
              { href: "/admin/users", label: "Users", icon: <GlassIcon icon={NAV_ICONS.users} /> },
              { href: "/admin/pages", label: "Pages", icon: <GlassIcon icon={NAV_ICONS.file} /> },
              { href: "/admin/links", label: "Links", icon: <GlassIcon icon={NAV_ICONS.links} /> },
              { href: "/admin/media", label: "Media", icon: <GlassIcon icon={NAV_ICONS.media} /> },
            ],
          },
        ]
      : []),
    ...(admin
      ? [
          {
            label: "Closed beta",
            items: [
              {
                href: "/admin/waitlist",
                label: "Waitlist",
                icon: <GlassIcon icon={SYMBOL_ICONS.mail} />,
                badge:
                  waitlist.waiting > 0 ? (
                    <span className="rounded-full bg-white/10 px-1.5 text-[0.6875rem] font-semibold text-ink-100 tabular-nums">
                      {waitlist.waiting}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : undefined,
              },
              {
                href: "/admin/invites",
                label: "Invites",
                icon: <GlassIcon icon={SYMBOL_ICONS.ticket} />,
              },
            ],
          },
        ]
      : []),
  ];

  const search: SearchEntry[] = [
    ...(moderator
      ? [{ title: "Overview", href: "/admin", keywords: ["stats", "signups", "totals"] }]
      : []),
    {
      title: moderator ? "Reports" : "Contact messages",
      href: "/admin/reports",
      keywords: ["abuse", "moderation", "queue", "flags", "contact", "questions"],
    },
    ...(moderator
      ? [
          {
            title: "Appeals",
            href: "/admin/appeals",
            keywords: ["unban", "ban appeal", "second look", "moderation"],
          },
          {
            title: "Decisions",
            href: "/admin/decisions",
            keywords: ["review", "auto-mod", "automod", "overturn", "strikes", "warnings", "bans"],
          },
          {
            title: "Team",
            href: "/admin/team",
            keywords: ["staff", "moderators", "stats", "activity"],
          },
        ]
      : []),
    ...(admin
      ? [
          {
            title: "Applications",
            href: "/admin/applications",
            keywords: ["verified", "verification", "organization", "staff", "hiring", "moderator"],
          },
          {
            title: "Ratings",
            href: "/admin/ratings",
            keywords: ["stars", "reviews", "feedback", "score", "comments"],
          },
          { title: "Audit log", href: "/admin/audit", keywords: ["history", "actions", "events"] },
          {
            title: "Discord bot",
            href: "/admin/discord",
            keywords: ["discord", "server", "automod", "tickets", "leveling", "logs", "giveaway"],
          },
          {
            title: "Bot console",
            href: "/admin/discord/console",
            keywords: ["discord", "bot", "logs", "console", "errors", "events", "debug"],
          },
        ]
      : []),
    ...(moderator
      ? [
          {
            title: "Users",
            href: "/admin/users",
            keywords: ["accounts", "suspend", "ban", "verify"],
          },
          { title: "Pages", href: "/admin/pages", keywords: ["profiles", "unpublish", "slugs"] },
          { title: "Links", href: "/admin/links", keywords: ["urls", "domains", "spam"] },
          { title: "Media", href: "/admin/media", keywords: ["uploads", "images", "files"] },
        ]
      : []),
    ...(admin
      ? [
          {
            title: "Waitlist",
            href: "/admin/waitlist",
            keywords: ["closed beta", "signups", "queue"],
          },
          { title: "Invites", href: "/admin/invites", keywords: ["codes", "closed beta", "beta"] },
        ]
      : []),
    { title: "Back to dashboard", href: "/dashboard", keywords: ["my page", "exit"] },
  ].map((e) => ({ ...e, screen: "Admin" }));

  return (
    <>
      <Scene className="opacity-40" />
      <AppShell
        navLabel="Admin"
        homeHref="/admin"
        tag={tag}
        groups={groups}
        search={search}
        bottom={
          <div className="grid gap-2">
            <Link
              href="/dashboard"
              className={buttonClass({ variant: "glass", size: "sm" }, "w-full")}
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to dashboard
            </Link>
            <p className="truncate pl-1 text-xs text-ink-400">
              <span className="text-ink-200">@{me.username}</span> · {roleLabel(me.role)}
            </p>
            <SocialLinks size="sm" className="pl-0.5" />
          </div>
        }
        mobileTitle={tag}
      >
        <main
          id="main"
          className="mx-auto grid w-full max-w-[80rem] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
        >
          {children}
        </main>
      </AppShell>
    </>
  );
}
