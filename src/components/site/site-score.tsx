"use client";

import { useEffect, useState } from "react";
import { Stars } from "@/components/stars";
import type { SiteScore as Score } from "@/lib/validation/rating";

/**
 * What members think of Refract. The page around it is prebuilt, so it asks once it's open, and
 * shows nothing until enough members have rated.
 */
export function SiteScore({ className }: { className?: string }) {
  const [score, setScore] = useState<Score | null>(null);
  useEffect(() => {
    let gone = false;
    fetch("/api/rating")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { score: Score | null } | null) => {
        if (!gone && body?.score) setScore(body.score);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);
  if (!score) return null;
  return (
    <p className={className}>
      <Stars value={score.average} />
      <span>
        <span className="font-medium text-ink-100">{score.average.toFixed(1)} out of 5</span> from{" "}
        {score.count.toLocaleString("en")} members
      </span>
    </p>
  );
}
