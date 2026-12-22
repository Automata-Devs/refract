import { ArrowRight, ArrowUpRight, ExternalLink, QrCode } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { feedbackHref, inEarlyAccess } from "@/config/early-access";
import { siteHost } from "@/config/site";
import { cn } from "@/lib/cn";
import { defaultTheme } from "@/lib/validation/theme";
import { getStats, type Stats } from "@/server/analytics";
import { REVIEWS } from "@/config/reviews";
import { isStaff } from "@/lib/roles";
import { requireUser } from "@/server/session";
import { Breakdown, referrerLabel } from "./analytics/breakdown";
import { TrafficChart } from "./analytics/traffic-chart";
import { CopyLink } from "./copy-link";
import { loadEditor } from "./editor-data";
import { OverviewPreview } from "./overview-preview";
import { pageData } from "./page-data";
import { PublishToggle } from "./publish-toggle";

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** The last seven days in words, next to the seven before. */
function week(series: Stats["series"]) {
  const sum = (from: number, to: number | undefined, key: "views" | "clicks") =>
    series.slice(from, to).reduce((n, d) => n + d[key], 0);
  const [views, clicks, before] = [
    sum(-7, undefined, "views"),
    sum(-7, undefined, "clicks"),
    sum(-14, -7, "views"),
  ];
  const diff = views - before;
  return {
    headline: views
      ? `${count(views, "visit")} and ${count(clicks, "link click")} in the last seven days`
      : "No visits in the last seven days",
    // Without anything before it, "more than last week" says nothing.
    change: !before
      ? null
      : diff === 0
        ? "As many visits as the seven days before."
        : `${count(Math.abs(diff), diff > 0 ? "more visit" : "fewer visit")} than the seven days before.`,
  };
}

export default async function OverviewPage() {
  const user = await requireUser();
  const { profile, props } = await loadEditor(user);
  const stats = await getStats(profile.id, 30);

  const links = props.blocks.filter((b) => b.type !== "social");
  const steps = [
    { done: !!props.avatarKey, label: "Add a photo", edit: "avatar", screen: "profile" },
    {
      done: props.details.bio.trim() !== "",
      label: "Write a short bio",
      edit: "bio",
      screen: "profile",
    },
    { done: links.length > 0, label: "Add your first link", screen: "links" },
    {
      done: props.blocks.some((b) => b.type === "social"),
      label: "Add your social icons",
      edit: "socials",
      screen: "links",
    },
    {
      done: JSON.stringify(props.theme) !== JSON.stringify(defaultTheme),
      label: "Pick a look",
      screen: "appearance",
    },
  ];
  const left = steps.filter((s) => !s.done);
  const untouched = left.length === steps.length && !props.published;

  const suspended = !!profile.suspendedAt;
  const live = props.published && !suspended;
  const hasVisits = stats.views + stats.clicks > 0;
  const { headline, change } = week(stats.series);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 pb-10 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:gap-x-14">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-10 lg:max-w-3xl">
        <h1 className="font-display text-4xl leading-none tracking-tight">
          Hi, {props.details.displayName || props.slug}
        </h1>

        <section aria-labelledby="page-status" className="-mt-4 grid gap-4">
          <h2 id="page-status" className="flex items-center gap-2 text-sm text-ink-300">
            <span
              aria-hidden
              className={cn("size-2 rounded-full", live ? "bg-success" : "bg-ink-500")}
            />
            {live
              ? "Your page is live"
              : suspended
                ? "Your page is suspended. The notice above explains why."
                : "Your page is a draft, only you can see it"}
          </h2>
          <p className="-mt-2 text-xl break-all text-ink-100 sm:text-2xl">
            <span className="text-ink-300">{siteHost}/</span>
            {props.slug}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {live ? <CopyLink slug={props.slug} variant="primary" /> : null}
            {suspended ? null : (
              <PublishToggle published={props.published} slug={props.slug} bare />
            )}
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
          </div>
        </section>

        {untouched ? (
          <section
            aria-labelledby="setup-heading"
            className="grid justify-items-start gap-3 rounded-2xl bg-(--accent) p-5 text-ink-950 sm:p-6"
          >
            <h2 id="setup-heading" className="font-display text-3xl leading-none tracking-tight">
              Set up your page
            </h2>
            <p className="max-w-md text-sm">
              Your name, a few links and a look. You see the page change as you go, and nothing is
              public until you publish.
            </p>
            <Link
              href="/onboarding/setup"
              className="mt-1 inline-flex h-11 items-center gap-2 rounded-(--radius-control) bg-ink-950 px-5 text-sm font-medium text-ink-100 transition-colors hover:bg-ink-800"
            >
              Start
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </section>
        ) : left.length ? (
          <section aria-labelledby="setup-heading">
            <h2 id="setup-heading" className="font-medium">
              {left.length === 1 ? "One thing left" : "Still to do"}
            </h2>
            <ul className="mt-2 divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {left.map((s) => (
                <li key={s.label}>
                  <Link
                    href={`/dashboard/${s.screen}${s.edit ? `#edit=${s.edit}` : ""}`}
                    className="group flex min-h-12 items-center justify-between gap-3 text-[0.9375rem] text-ink-200 hover:text-ink-100"
                  >
                    {s.label}
                    <ArrowRight
                      className="size-4 text-ink-400 transition-transform group-hover:translate-x-1 group-hover:text-(--accent)"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="traffic-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="traffic-heading" className="font-medium">
              Traffic
            </h2>
            {hasVisits ? (
              <Link
                href="/dashboard/analytics"
                className="rounded text-sm text-ink-300 underline-offset-4 hover:text-ink-100 hover:underline"
              >
                Full analytics
              </Link>
            ) : null}
          </div>
          {hasVisits ? (
            <>
              <p className="mt-2 font-display text-3xl leading-[1.1] tracking-tight text-balance sm:text-4xl">
                {headline}
              </p>
              {change ? <p className="mt-1.5 text-sm text-ink-300">{change}</p> : null}
              <div className="mt-6">
                <TrafficChart series={stats.series} />
              </div>
              <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 sm:grid-cols-2">
                <Breakdown
                  title="Most opened links"
                  unit="Clicks in 30 days"
                  empty="Nobody opened a link in the last 30 days."
                  rows={stats.links.slice(0, 4).map((l) => ({
                    key: l.id ?? "deleted",
                    label: l.title ?? "Deleted link",
                    n: l.n,
                  }))}
                />
                <Breakdown
                  title="Where people came from"
                  unit="Views in 30 days"
                  empty="No visits yet."
                  rows={stats.referrers.slice(0, 4).map((r) => ({
                    key: r.key ?? "direct",
                    label: referrerLabel(r.key),
                    n: r.n,
                  }))}
                />
              </div>
            </>
          ) : (
            <p className="mt-2 max-w-lg text-sm text-ink-300">
              {live
                ? "No visits yet. Put your link in your bios and stream panels; visits show up here within a few seconds."
                : "Once your page is live, you'll see here how many people visit and what they open."}
            </p>
          )}
        </section>

        {REVIEWS.ask && !isStaff(user.role) ? (
          <section
            aria-labelledby="review-heading"
            className="grid justify-items-start gap-3 border-t border-white/[0.08] pt-6"
          >
            <h2 id="review-heading" className="font-medium">
              How do you like Refract?
            </h2>
            <p className="max-w-lg text-sm text-ink-300">
              Good or bad, tell others on Trustpilot. Reviews are published there under the name you
              use on Trustpilot, and we can&apos;t change them.
            </p>
            <a
              href={REVIEWS.writeUrl}
              target="_blank"
              rel="noopener"
              className={buttonClass({ variant: "glass", size: "sm" })}
            >
              Write a review
              <ArrowUpRight className="size-3.5" aria-hidden />
              <span className="sr-only">on Trustpilot (opens in a new tab)</span>
            </a>
          </section>
        ) : null}

        {inEarlyAccess() ? (
          <p className="border-t border-white/[0.08] pt-5 text-sm text-ink-300">
            Refract is in early access, so the odd thing may break.{" "}
            <Link
              href={feedbackHref ?? "/contact"}
              className="text-ink-100 underline decoration-white/30 underline-offset-4 hover:decoration-current"
            >
              Tell us what you run into
            </Link>
            .
          </p>
        ) : null}
      </div>

      <aside aria-label="Preview" className="hidden lg:block">
        <div className="sticky top-6 grid gap-3">
          <OverviewPreview data={pageData(props)} />
          <p className="text-center text-xs text-ink-400">
            Click any part of your page to edit it.
          </p>
        </div>
      </aside>
    </div>
  );
}
