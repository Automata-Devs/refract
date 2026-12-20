import {
  ArrowUpRight,
  ChartNoAxesColumn,
  Check,
  ExternalLink,
  Layers,
  Link2,
  Palette,
  QrCode,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { defaultTheme } from "@/lib/validation/theme";
import { getStats } from "@/server/analytics";
import { requireUser } from "@/server/session";
import { TrafficChart } from "./analytics/traffic-chart";
import { CopyLink } from "./copy-link";
import { loadEditor } from "./editor-data";
import { PageHeader } from "./page-header";
import { Preview } from "./preview";
import { PublishToggle } from "./publish-toggle";
import { BetaTag } from "@/components/beta-tag";
import { feedbackHref, inEarlyAccess } from "@/config/early-access";
import { siteHost } from "@/config/site";

const fmt = (n: number) => n.toLocaleString("en");

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Glass role="group" aria-label={label} className="grid content-between gap-4 p-4">
      <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">{label}</p>
      <div>
        <p className="font-display text-4xl leading-none tracking-tight tabular-nums">{value}</p>
        <p className="mt-1.5 text-xs text-ink-400">{hint}</p>
      </div>
    </Glass>
  );
}

function Action({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="group glass flex items-center gap-3 rounded-(--radius-pane) p-3.5 transition-colors hover:bg-white/[0.06]"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-(--accent) [&_svg]:size-[1.125rem]"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-sm font-medium text-ink-100">
          {title}
          <ArrowUpRight
            className="size-4 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        </span>
        <span className="block truncate text-xs text-ink-400">{text}</span>
      </span>
    </Link>
  );
}

export default async function OverviewPage() {
  const user = await requireUser();
  const { profile, props } = await loadEditor(user);
  const stats = await getStats(profile.id, 30);

  const content = props.blocks.filter((b) => b.type !== "social");
  const steps = [
    { done: !!props.avatarKey, label: "Add a profile photo", href: "/dashboard/profile" },
    {
      done: props.details.bio.trim() !== "",
      label: "Write a short bio",
      href: "/dashboard/profile",
    },
    {
      done: content.some((b) => b.type === "link"),
      label: "Add your first link",
      href: "/dashboard/links",
    },
    {
      done: props.blocks.some((b) => b.type === "social"),
      label: "Add social icons",
      href: "/dashboard/links",
    },
    {
      done: JSON.stringify(props.theme) !== JSON.stringify(defaultTheme),
      label: "Pick a look in Appearance",
      href: "/dashboard/appearance",
    },
    { done: props.published, label: "Publish your page", href: null },
  ];
  const done = steps.filter((s) => s.done).length;
  const percent = Math.round((done / steps.length) * 100);

  const previewData = {
    id: props.id,
    slug: props.slug,
    ...props.details,
    theme: props.theme,
    avatarKey: props.avatarKey,
    blocks: props.blocks.filter((b) => b.visible && !b.flagged),
    extras: props.extras,
    badges: props.badges,
    viewCount: props.viewCount,
    joinedAt: props.joinedAt,
    uid: props.uid,
    team: props.team,
    premium: props.premium,
  };
  const suspended = !!profile.suspendedAt;
  const live = props.published && !suspended;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        eyebrow="Overview"
        title={
          <>
            Hi, <span className="italic">{props.details.displayName || props.slug}</span>
          </>
        }
        description="How this page is doing, and what is left to set up."
      />

      {inEarlyAccess() ? (
        <section
          aria-labelledby="beta-note"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm"
        >
          <BetaTag />
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="beta-note" className="font-medium text-ink-100">
              Refract is in early access
            </h2>
            <p className="text-ink-400">
              Things may change and the odd thing may break. You keep the Early supporter badge for
              joining now.
            </p>
          </div>
          {feedbackHref ? (
            <a href={feedbackHref} className={buttonClass({ variant: "glass", size: "sm" })}>
              Send feedback
            </a>
          ) : (
            <Link href="/contact" className={buttonClass({ variant: "glass", size: "sm" })}>
              Send feedback
            </Link>
          )}
        </section>
      ) : null}

      <Glass
        prism
        as="section"
        aria-labelledby="page-status"
        className="relative grid gap-6 overflow-hidden p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_12rem]"
      >
        <div className="grid min-w-0 content-center gap-4">
          <h2
            id="page-status"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-xs font-normal tracking-wider text-ink-200 uppercase"
          >
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                live ? "bg-success shadow-[0_0_10px] shadow-success" : "bg-ink-500",
              )}
            />
            {live ? "Public" : suspended ? "Suspended" : "Draft"}
          </h2>
          <p className="font-display text-3xl leading-[1.05] tracking-tight break-all sm:text-5xl">
            <span className="text-ink-400">{siteHost}/</span>
            {props.slug}
          </p>
          <p className="max-w-md text-sm text-ink-300">
            {live
              ? "Anyone with the link can see it. Put it in your bios, stream panels and email signature."
              : suspended
                ? "Visitors can't see this page. The notice above explains why."
                : "Only you can see it for now. Publish when it looks right."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyLink slug={props.slug} variant={live ? "primary" : "glass"} />
            <Link href="/dashboard/share" className={buttonClass({ variant: "glass", size: "sm" })}>
              <QrCode className="size-4" aria-hidden />
              Share
            </Link>
            <Link
              href={`/${props.slug}`}
              target="_blank"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Open
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </Link>
            <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" aria-hidden />
            <PublishToggle published={props.published} slug={props.slug} />
          </div>
        </div>
        <div aria-hidden inert className="hidden lg:block">
          <div className="relative h-[15rem] w-[12rem] overflow-hidden rounded-[1.25rem] mask-[linear-gradient(to_bottom,black_70%,transparent)]">
            <div className="absolute top-0 left-0 h-[28rem] w-[22.4rem] origin-top-left scale-[0.5357]">
              <Preview data={previewData} scroll={false} className="h-full" />
            </div>
          </div>
        </div>
      </Glass>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Views" value={fmt(stats.views)} hint="Last 30 days" />
        <Stat label="Visitors" value={fmt(stats.visitors)} hint="Last 30 days, counted per day" />
        <Stat label="Link clicks" value={fmt(stats.clicks)} hint="Last 30 days" />
        <Stat
          label="Click rate"
          value={stats.views ? `${((stats.clicks / stats.views) * 100).toFixed(1)}%` : "–"}
          hint="Clicks per view, last 30 days"
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Glass as="section" aria-labelledby="traffic-heading" className="p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="traffic-heading" className="font-medium">
              Traffic
            </h2>
            <Link
              href="/dashboard/analytics"
              className="text-sm text-ink-300 underline-offset-4 hover:text-ink-100 hover:underline"
            >
              Full analytics
            </Link>
          </div>
          {stats.views + stats.clicks > 0 ? (
            <TrafficChart series={stats.series} />
          ) : (
            <div className="grid place-items-center gap-2 py-10 text-center">
              <p className="font-medium">No visits yet</p>
              <p className="max-w-sm text-sm text-ink-400">
                {props.published
                  ? "Share your link and visits will show up here within a few seconds."
                  : "Publish your page and share it. Visits show up here within a few seconds."}
              </p>
            </div>
          )}
        </Glass>

        <Glass as="section" aria-labelledby="setup-heading" className="p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="setup-heading" className="font-medium">
              Setup
            </h2>
            <p className="font-mono text-xs text-ink-300 tabular-nums">
              {done}/{steps.length}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Setup progress"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
          >
            <div className="h-full rounded-full bg-(--accent)" style={{ width: `${percent}%` }} />
          </div>
          <ul className="mt-4 grid gap-1">
            {steps.map((s) => {
              const row = (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border",
                      s.done
                        ? "border-transparent bg-(--accent) text-ink-950"
                        : "border-white/20 text-transparent",
                    )}
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  <span className={cn("flex-1", s.done ? "text-ink-400" : "text-ink-100")}>
                    {s.label}
                    <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                  </span>
                </>
              );
              return (
                <li key={s.label}>
                  {s.href && !s.done ? (
                    <Link
                      href={s.href}
                      className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/[0.04]"
                    >
                      {row}
                      <ArrowUpRight className="size-4 text-ink-400" aria-hidden />
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-2 py-2 text-sm">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Glass>
      </div>

      <section aria-labelledby="actions-heading" className="grid gap-2">
        <h2
          id="actions-heading"
          className="font-mono text-[0.6875rem] tracking-[0.16em] text-ink-400 uppercase"
        >
          Jump to
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <Action
            href="/dashboard/links"
            icon={<Link2 />}
            title="Links"
            text={`${content.length} ${content.length === 1 ? "block" : "blocks"} on this page`}
          />
          <Action
            href="/dashboard/profile"
            icon={<UserRound />}
            title="Profile"
            text="Photo, name, bio, status and live presence"
          />
          <Action
            href="/dashboard/appearance"
            icon={<Palette />}
            title="Appearance"
            text="Templates, backgrounds, fonts and effects"
          />
          <Action
            href="/dashboard/share"
            icon={<QrCode />}
            title="Share"
            text="Copy your link, get a QR code"
          />
          <Action
            href="/dashboard/analytics"
            icon={<ChartNoAxesColumn />}
            title="Analytics"
            text="Views, clicks, referrers and countries"
          />
          <Action
            href="/dashboard/pages"
            icon={<Layers />}
            title="Pages"
            text="Run more than one page from this account"
          />
        </div>
      </section>
    </div>
  );
}
