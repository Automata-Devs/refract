"use client";

import { useState } from "react";

const W = 600;
const H = 140;
const PAD_B = 18;

/**
 * One series of daily bars: thin marks with rounded tops on a shared baseline, a hover tooltip
 * per bar (hit area is the full column), and a hidden table for screen readers.
 */
export function BarChart({
  label,
  data,
  unit,
}: {
  label: string;
  data: { day: string; value: number }[];
  unit: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const col = W / data.length;
  const bar = Math.max(2, col - 2); // 2px surface gap between bars
  const fmt = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const total = data.reduce((n, d) => n + d.value, 0);
  const h = hover === null ? null : data[hover];

  return (
    <figure className="grid gap-2">
      <figcaption className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-200">{label}</span>
        <span className="text-ink-400 tabular-nums">
          {h
            ? `${fmt(h.day)}: ${h.value.toLocaleString("en")} ${unit}`
            : `${total.toLocaleString("en")} in 30 days`}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label={`${label}, last 30 days: ${total} ${unit}`}
        onMouseLeave={() => setHover(null)}
      >
        <line x1={0} x2={W} y1={H - PAD_B} y2={H - PAD_B} stroke="rgb(255 255 255 / 0.12)" />
        {data.map((d, i) => {
          const bh = d.value === 0 ? 0 : Math.max(3, ((H - PAD_B - 8) * d.value) / max);
          const x = i * col + (col - bar) / 2;
          const y = H - PAD_B - bh;
          const r = Math.min(4, bar / 2, bh);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)}>
              <rect x={i * col} y={0} width={col} height={H} fill="transparent" />
              {bh > 0 ? (
                <path
                  d={`M${x},${H - PAD_B} V${y + r} Q${x},${y} ${x + r},${y} H${x + bar - r} Q${x + bar},${y} ${x + bar},${y + r} V${H - PAD_B} Z`}
                  fill="var(--accent)"
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              ) : null}
            </g>
          );
        })}
        {[0, data.length - 1].map((i) => (
          <text
            key={i}
            x={i === 0 ? 0 : W}
            y={H - 4}
            textAnchor={i === 0 ? "start" : "end"}
            className="fill-ink-400 text-[11px]"
          >
            {data[i] ? fmt(data[i].day) : ""}
          </text>
        ))}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>{unit}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
