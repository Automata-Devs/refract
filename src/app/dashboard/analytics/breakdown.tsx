import Link from "next/link";
import type { ReactNode } from "react";

const fmt = (n: number) => n.toLocaleString("en");

/** A ranked list where each row's bar shows its share of the largest row. */
export function Breakdown({
  title,
  rows,
  unit,
  empty,
  more,
}: {
  title: string;
  rows: { key: string; label: ReactNode; n: number; note?: string }[];
  unit: string;
  empty: string;
  /** Where the full list is. */
  more?: { href: string; label: string };
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section aria-label={title} className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">{title}</h2>
        {more ? (
          <Link
            href={more.href}
            className="rounded text-sm text-ink-300 underline-offset-4 hover:text-ink-100 hover:underline"
          >
            {more.label}
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-ink-300">{empty}</p>
      ) : (
        <table className="mt-3 w-full table-fixed text-sm">
          {/* Visually hidden headers; the cells (not sr-only) set the fixed column widths. */}
          <thead>
            <tr>
              <th scope="col" className="p-0">
                <span className="sr-only">{title}</span>
              </th>
              <th scope="col" className="w-24 p-0">
                <span className="sr-only">{unit}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="relative py-0.5 pr-3 text-left font-normal">
                  <span
                    className="absolute inset-y-0.5 left-0 rounded-[4px] bg-(--accent)/15"
                    style={{ width: `${(r.n / max) * 100}%` }}
                    aria-hidden
                  />
                  <span className="relative block truncate px-2.5 py-1.5">{r.label}</span>
                </th>
                <td className="py-0.5 text-right tabular-nums">
                  {fmt(r.n)}
                  {r.note ? <span className="ml-2 text-xs text-ink-400">{r.note}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function referrerLabel(host: string | null) {
  if (!host) return "Direct or unknown";
  if (host === "qr") return "QR code";
  return host;
}
