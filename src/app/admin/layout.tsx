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
import { pendingApplicationCount } from "@/server/applications";
import { waitlistCounts } from "@/server/invites";
import { isAdmin, isModerator, roleLabel } from "@/lib/roles";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

const tag = (
  <span className="rounded-md border border-(--accent)/40 px-1.5 py-0.5 font-mono text-[0.625rem] tracking-wider text-(--accent) uppercase">
    Admin
  </span>
);

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const me = await requireStaff();
  const admin = isAdmin(me.role);
  const moderator = isModerator(me.role);
  const [open, waitlist, applications] = await Promise.all([
    openReportCount({ contactOnly: !moderator }),
    admin ? waitlistCounts() : Promise.resolve({ waiting: 0, invited: 0 }),
    admin ? pendingApplicationCount() : Promise.resolve(0),
  ]);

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
                href: "/admin/audit",
                label: "Audit log",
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
    ...(admin
      ? [
          {
            title: "Applications",
            href: "/admin/applications",
            keywords: ["verified", "verification", "organization", "staff", "hiring", "moderator"],
          },
          { title: "Audit log", href: "/admin/audit", keywords: ["history", "actions", "events"] },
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
            <p className="truncate pl-1 font-mono text-xs text-ink-400">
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
