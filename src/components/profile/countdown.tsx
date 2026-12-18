"use client";

import { useEffect, useState } from "react";

const UNITS = [
  ["days", 86_400_000],
  ["hours", 3_600_000],
  ["min", 60_000],
  ["sec", 1000],
] as const;

function parts(ms: number) {
  let rest = Math.max(0, ms);
  return UNITS.map(([label, size]) => {
    const n = Math.floor(rest / size);
    rest -= n * size;
    return { label, n };
  });
}

/** Live countdown. Renders a static date on the server, so the page works without JS. */
export function Countdown({
  title,
  at,
  doneText,
}: {
  title: string;
  at: string;
  doneText: string;
}) {
  const target = new Date(at).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const done = now !== null && now >= target;
  const when = new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="rounded-(--p-radius) border border-(--p-border) bg-(--p-item) px-4 py-4 text-center">
      <p className="text-sm font-medium">{title}</p>
      {done ? (
        <p className="mt-2 text-lg font-semibold text-(--accent)">{doneText || "It's here!"}</p>
      ) : now === null ? (
        <p className="mt-2 font-mono text-sm text-(--p-muted)">
          <time dateTime={at}>{when}</time>
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-4 gap-2" role="timer" aria-label={`Until ${when}`}>
          {parts(target - now).map((p) => (
            <div key={p.label} className="rounded-(--radius-control) bg-(--p-item) py-2">
              <span className="block font-mono text-xl font-semibold tabular-nums">
                {String(p.n).padStart(2, "0")}
              </span>
              <span className="block text-[0.625rem] tracking-wider text-(--p-faint) uppercase">
                {p.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
