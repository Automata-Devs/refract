import { Lock, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Glass } from "@/components/ui/glass";
import { limit } from "@/config/plans";
import { planOf } from "@/server/billing";
import { RANGES, type Range } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { getStats, type Stats } from "@/server/analytics";
import { getCurrentProfile } from "@/server/current-page";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { TrafficChart } from "./traffic-chart";

export const metadata: Metadata = { title: "Analytics" };

const RANGE_LABELS: Record<Range, [string, string]> = {
  7: ["7 days", "7d"],
  30: ["30 days", "30d"],
  90: ["90 days", "90d"],
  365: ["1 year", "1y"],
};

/** Full label on wider screens, a compact one on phones; screen readers always get the full one. */
function RangeLabel({ r }: { r: Range }) {
  return (
    <>
      <span className="max-sm:sr-only">{RANGE_LABELS[r][0]}</span>
      <span className="sm:hidden" aria-hidden>
        {RANGE_LABELS[r][1]}
      </span>
    </>
  );
}
const DEVICE_LABELS: Record<string, string> = {
  mobile: "Mobile",
  tablet: "Tablet",
  desktop: "Desktop",
};
const regions = new Intl.DisplayNames(["en"], { type: "region" });

const fmt = (n: number) => n.toLocaleString("en");

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Glass role="group" aria-label={label} className="grid content-between gap-4 p-4">
      <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">{label}</p>
      <div>
        <p className="font-display text-4xl leading-none tracking-tight tabular-nums">{value}</p>
        {hint ? <p className="mt-1.5 text-xs text-ink-400">{hint}</p> : null}
      </div>
    </Glass>
  );
}

/** A ranked list where each row's bar shows its share of the largest row. */
function Breakdown({
  title,
  rows,
  unit,
  empty,
}: {
  title: string;
  rows: { key: string; label: ReactNode; n: number }[];
  unit: string;
  empty: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Glass as="section" aria-label={title} className="p-4 sm:p-5">
      <h2 className="font-medium">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-ink-400">{empty}</p>
      ) : (
        <table className="mt-4 w-full table-fixed text-sm">
          {/* Visually hidden headers; the cells (not sr-only) set the fixed column widths. */}
          <thead>
            <tr>
              <th scope="col" className="p-0">
                <span className="sr-only">{title}</span>
              </th>
              <th scope="col" className="w-16 p-0">
                <span className="sr-only">{unit}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="relative py-1 pr-3 text-left font-normal">
                  <span
                    className="absolute inset-y-1 left-0 rounded-[4px] bg-(--accent)/15"
                    style={{ width: `${(r.n / max) * 100}%` }}
                    aria-hidden
                  />
                  <span className="relative block truncate px-2.5 py-1">{r.label}</span>
                </th>
                <td className="py-1 text-right text-ink-300 tabular-nums">{fmt(r.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Glass>
  );
}

function referrerLabel(host: string | null) {
  if (!host) return "Direct or unknown";
  if (host === "qr") return "QR code";
  return host;
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/dashboard/analytics">) {
  const user = await requireUser();
  const profile = (await getCurrentProfile(user.id))!;
  const maxDays = limit(planOf(user), "analyticsDays");
  const requested = Number((await searchParams).range);
  const range: Range =
    RANGES.includes(requested as Range) && requested <= maxDays
      ? (requested as Range)
      : maxDays >= 30
        ? 30
        : 7;
  const stats: Stats = await getStats(profile.id, range);
  const rate = stats.views ? `${((stats.clicks / stats.views) * 100).toFixed(1)}%` : "–";
  const hasData = stats.views + stats.clicks > 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Visits and link clicks on this page. Private by design: no cookies, no IP addresses."
        actions={
          <nav
            aria-label="Time range"
            className="flex gap-1 rounded-(--radius-control) border border-white/10 bg-ink-900/60 p-1"
          >
            {RANGES.map((r) => {
              const locked = r > maxDays;
              return locked ? (
                <span
                  key={r}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-ink-400"
                  title="Longer history comes with Pro"
                >
                  <Lock className="size-3" aria-hidden />
                  <RangeLabel r={r} />
                  <span className="sr-only"> (Pro)</span>
                </span>
              ) : (
                <Link
                  key={r}
                  href={`/dashboard/analytics?range=${r}`}
                  aria-current={r === range ? "page" : undefined}
                  className={cn(
                    "rounded-[calc(var(--radius-control)-4px)] px-3 py-1.5 text-sm text-ink-300 transition-colors hover:text-ink-100",
                    r === range && "bg-white/10 text-ink-100",
                  )}
                >
                  <RangeLabel r={r} />
                </Link>
              );
            })}
          </nav>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile label="Views" value={fmt(stats.views)} />
        <Tile label="Unique visitors" value={fmt(stats.visitors)} hint="Counted per day" />
        <Tile label="Link clicks" value={fmt(stats.clicks)} />
        <Tile label="Click rate" value={rate} hint="Clicks per view" />
      </div>

      <Glass as="section" aria-label="Traffic" className="p-4 sm:p-5">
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
      </Glass>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Breakdown
          title="Top links"
          unit="Clicks"
          empty="No link clicks yet."
          rows={stats.links.map((l) => ({
            key: l.id ?? "deleted",
            label: l.title ?? "Deleted link",
            n: l.n,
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

      <p className="flex items-start gap-2 text-sm text-ink-400">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        No cookies and no IP addresses are stored. Bots, link previews and your own visits
        aren&apos;t counted, and repeat views within 30 minutes count once. Days are in UTC.
      </p>
    </div>
  );
}
