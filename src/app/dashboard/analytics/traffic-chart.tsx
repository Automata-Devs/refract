"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { Segmented } from "../controls";

type Point = { day: string; views: number; clicks: number };
type Metric = "views" | "clicks";

const fmtDay = (
  iso: string,
  opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { ...opts, timeZone: "UTC" });

/** Long ranges are summed per week so bars stay legible. */
function bucket(series: Point[]) {
  if (series.length <= 90) return series.map((p) => ({ ...p, label: fmtDay(p.day) }));
  const out: (Point & { label: string })[] = [];
  for (let i = 0; i < series.length; i += 7) {
    const week = series.slice(i, i + 7);
    out.push({
      day: week[0].day,
      label: `Week of ${fmtDay(week[0].day)}`,
      views: week.reduce((n, p) => n + p.views, 0),
      clicks: week.reduce((n, p) => n + p.clicks, 0),
    });
  }
  return out;
}

/** Rounds the axis max up to a readable number (1, 2, 5 × 10ⁿ). */
function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * pow).find((n) => n >= v)!;
}

export function TrafficChart({ series }: { series: Point[] }) {
  const [metric, setMetric] = useState<Metric>("views");
  const [active, setActive] = useState<number | null>(null);
  const points = bucket(series);
  const max = niceMax(Math.max(...points.map((p) => p[metric])));
  const shown = active !== null ? points[active] : null;
  const label = metric === "views" ? "Views" : "Clicks";

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Chart metric"
          value={metric}
          options={[
            { value: "views", label: "Views" },
            { value: "clicks", label: "Clicks" },
          ]}
          onChange={setMetric}
        />
        <p className="min-h-5 text-sm text-ink-300" aria-live="polite">
          {shown ? (
            <>
              <span className="text-ink-400">{shown.label}: </span>
              <span className="font-medium text-ink-100 tabular-nums">
                {shown[metric].toLocaleString("en")}
              </span>{" "}
              {metric}
            </>
          ) : (
            <span className="text-ink-400">Hover or use arrow keys for daily numbers</span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div
          className="flex h-48 flex-col justify-between text-right font-mono text-[0.6875rem] text-ink-400 tabular-nums"
          aria-hidden
        >
          <span className="-translate-y-1/2">{max.toLocaleString("en")}</span>
          <span>{(max / 2).toLocaleString("en")}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div
          role="img"
          aria-label={`${label} per ${series.length > 90 ? "week" : "day"}. A table with the same data follows.`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const d = e.key === "ArrowLeft" ? -1 : 1;
            setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length) + d)));
          }}
          onBlur={() => setActive(null)}
          onMouseLeave={() => setActive(null)}
          className="relative h-48 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)/40"
        >
          {/* Recessive gridlines at 0, ½ and max. */}
          <div
            className="pointer-events-none absolute inset-0 flex flex-col justify-between"
            aria-hidden
          >
            <span className="border-t border-white/[0.06]" />
            <span className="border-t border-white/[0.06]" />
            <span className="border-t border-white/15" />
          </div>
          <div
            className={cn("absolute inset-0 flex items-end", points.length <= 90 && "gap-[2px]")}
          >
            {points.map((p, i) => (
              <div
                key={p.day}
                className="flex h-full min-w-0 flex-1 items-end"
                onMouseEnter={() => setActive(i)}
              >
                <div
                  className={cn(
                    "w-full rounded-t-[4px] bg-(--accent) transition-[height,opacity] duration-300",
                    active !== null && active !== i && "opacity-45",
                  )}
                  style={{ height: `${(p[metric] / max) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div />
        <div
          className="mt-2 flex justify-between font-mono text-[0.6875rem] text-ink-400"
          aria-hidden
        >
          <span>{points[0] && fmtDay(points[0].day)}</span>
          <span>{points.at(-1) && fmtDay(points.at(-1)!.day)}</span>
        </div>
      </div>

      <table className="sr-only">
        <caption>{label} over time</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Views</th>
            <th scope="col">Clicks</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <th scope="row">{p.label}</th>
              <td>{p.views}</td>
              <td>{p.clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
