import { Download, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { billing } from "@/config/billing";
import { can, historyLabel, limit } from "@/config/plans";
import { PlusTag } from "@/components/plus-tag";
import { buttonClass } from "@/components/ui/button";
import { planOf } from "@/server/billing";
import { RANGES, type Range } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { getStats, type Stats } from "@/server/analytics";
import { getCurrentProfile } from "@/server/current-page";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { Breakdown, referrerLabel } from "./breakdown";
import { TrafficChart } from "./traffic-chart";

export const metadata: Metadata = { title: "Analytics" };

const RANGE_LABELS: Record<Range, string> = {
  7: "7 days",
  30: "30 days",
  90: "90 days",
  365: "1 year",
};
const DEVICE_LABELS: Record<string, string> = {
  mobile: "Mobile",
  tablet: "Tablet",
  desktop: "Desktop",
};
const regions = new Intl.DisplayNames(["en"], { type: "region" });

const fmt = (n: number) => n.toLocaleString("en");

/** One number, with how it moved since the period before when that's known. */
function Figure({
  label,
  value,
  hint,
  now,
  before,
  range,
}: {
  label: string;
  value: string;
  hint?: string;
  now?: number;
  before?: number;
  range: Range;
}) {
  const change = now !== undefined && before !== undefined ? now - before : null;
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <p className="text-sm text-ink-300">{label}</p>
      <p className="mt-1.5 font-display text-5xl leading-none tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-2 text-xs text-ink-300">
        {change === null
          ? hint
          : change === 0
            ? `Same as the ${range} days before`
            : `${fmt(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than the ${range} days before`}
      </p>
    </div>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/dashboard/analytics">) {
  const user = await requireUser();
  const profile = (await getCurrentProfile(user.id))!;
  const plan = planOf(user);
  const maxDays = limit(plan, "analyticsDays");
  const exportable = can(plan, "analyticsExport");
  // Only periods the plan keeps events for.
  const ranges = RANGES.filter((r) => r <= maxDays);
  const requested = Number((await searchParams).range) as Range;
  const range: Range = ranges.includes(requested) ? requested : maxDays >= 30 ? 30 : 7;
  const stats: Stats = await getStats(profile.id, range, maxDays);
  const rate = stats.views ? `${((stats.clicks / stats.views) * 100).toFixed(1)}%` : "–";
  const hasData = stats.views + stats.clicks > 0;

  return (
    <div className="grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-10">
      <PageHeader
        title="Analytics"
        description="Visits and link clicks on this page. Private by design: no cookies, no IP addresses."
        actions={
          <nav
            aria-label="Time range"
            className="flex gap-1 rounded-(--radius-control) border border-white/10 bg-ink-900/60 p-1"
          >
            {ranges.map((r) => (
              <Link
                key={r}
                href={`/dashboard/analytics?range=${r}`}
                aria-current={r === range ? "page" : undefined}
                className={cn(
                  "rounded-[calc(var(--radius-control)-4px)] px-3 py-1.5 text-sm text-ink-300 transition-colors hover:text-ink-100",
                  r === range && "bg-white/10 text-ink-100",
                )}
              >
                {RANGE_LABELS[r]}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-2 gap-x-6 gap-y-8 xl:grid-cols-4">
        <Figure
          label="Views"
          value={fmt(stats.views)}
          now={stats.views}
          before={stats.previous?.views}
          range={range}
        />
        <Figure
          label="Unique visitors"
          value={fmt(stats.visitors)}
          hint="Counted per day"
          now={stats.visitors}
          before={stats.previous?.visitors}
          range={range}
        />
        <Figure
          label="Link clicks"
          value={fmt(stats.clicks)}
          now={stats.clicks}
          before={stats.previous?.clicks}
          range={range}
        />
        <Figure label="Click rate" value={rate} hint="Clicks per view" range={range} />
      </div>

      <section aria-label="Traffic">
        {hasData ? (
          <TrafficChart series={stats.series} />
        ) : (
          <div className="grid place-items-center gap-2 py-12 text-center">
            <p className="font-medium">No visits yet</p>
            <p className="max-w-sm text-sm text-ink-400">
              {profile.published
                ? "Share your page and visits will show up here within a few seconds."
                : "Publish your page and share it. Visits show up here within a few seconds."}
            </p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 border-t border-white/[0.08] pt-8 lg:grid-cols-2">
        <Breakdown
          title="Top links"
          unit="Clicks, and clicks per view"
          empty="No link clicks yet."
          rows={stats.links.map((l) => ({
            key: l.id ?? "deleted",
            label: l.title ?? "Deleted link",
            n: l.n,
            note: stats.views ? `${((l.n / stats.views) * 100).toFixed(0)}%` : undefined,
          }))}
        />
        <Breakdown
          title="Referrers"
          unit="Views"
          empty="No visits yet."
          rows={stats.referrers.map((r) => ({
            key: r.key ?? "direct",
            label: referrerLabel(r.key),
            n: r.n,
          }))}
        />
        <Breakdown
          title="Countries"
          unit="Views"
          empty="No visits yet."
          rows={stats.countries.map((c) => ({
            key: c.key ?? "unknown",
            label: c.key ? (regions.of(c.key) ?? c.key) : "Unknown",
            n: c.n,
          }))}
        />
        <Breakdown
          title="Devices"
          unit="Views"
          empty="No visits yet."
          rows={stats.devices.map((d) => ({
            key: d.key ?? "unknown",
            label: DEVICE_LABELS[d.key ?? ""] ?? "Unknown",
            n: d.n,
          }))}
        />
      </div>

      <section aria-labelledby="download" className="grid gap-3 border-t border-white/[0.09] pt-6">
        <h2 id="download" className="flex items-center gap-2 font-medium">
          Download
          {exportable ? null : <PlusTag />}
        </h2>
        {exportable ? (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["daily", "Views and clicks per day"],
                ["links", "Clicks per link"],
              ] as const
            ).map(([sheet, label]) => (
              <a
                key={sheet}
                href={`/dashboard/analytics/export?range=${range}&sheet=${sheet}`}
                download
                className={buttonClass({ variant: "glass", size: "sm" })}
              >
                <Download className="size-4" aria-hidden />
                {label}
              </a>
            ))}
          </div>
        ) : null}
        <p className="text-sm text-ink-300">
          {exportable
            ? `The ${RANGE_LABELS[range]} shown above, as a CSV file for Excel, Numbers or Google Sheets.`
            : `With ${billing.name}, download your analytics as a spreadsheet and keep ${historyLabel("plus")} of history instead of ${historyLabel("free")}.`}{" "}
          {exportable ? null : (
            <Link href="/dashboard/billing" className="text-ink-100 underline underline-offset-2">
              See {billing.name}
            </Link>
          )}
        </p>
      </section>

      <p className="flex items-start gap-2 text-sm text-ink-400">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        No cookies and no IP addresses are stored. Bots, link previews and your own visits
        aren&apos;t counted, and repeat views within 30 minutes count once. Days are in UTC.
      </p>
    </div>
  );
}
