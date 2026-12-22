"use client";

import { useEffect, useState } from "react";

const TYPE_MS = 45;
const ERASE_MS = 18;
const HOLD_MS = 2400;

/**
 * The bio, typed out a line at a time; with more than one line it goes round. Every line holds its
 * place invisibly, so the page never jumps. Screen readers, and visitors who prefer reduced motion,
 * get the whole bio as plain text.
 */
export function TypedBio({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim());
  const key = lines.join("\n");
  const [at, setAt] = useState({ line: 0, chars: Infinity });

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const all = key.split("\n").map((l) => Array.from(l));
    let line = 0;
    let chars = 0;
    let erasing = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const full = all[line].length;
      if (erasing) {
        chars -= 1;
        if (chars <= 0) {
          erasing = false;
          line = (line + 1) % all.length;
          chars = 0;
        }
      } else chars += 1;
      setAt({ line, chars });
      if (!erasing && chars >= full) {
        if (all.length === 1) return; // one line: typed once, then it stays
        erasing = true;
        timer = setTimeout(tick, HOLD_MS);
      } else timer = setTimeout(tick, erasing ? ERASE_MS : TYPE_MS);
    };
    timer = setTimeout(tick, 500);
    return () => clearTimeout(timer);
  }, [key]);

  const line = lines[at.line] ?? lines[0] ?? "";
  return (
    <>
      <span className="sr-only motion-reduce:not-sr-only">{text}</span>
      <span aria-hidden className="grid motion-reduce:hidden">
        {lines.map((l, i) => (
          <span key={i} className="invisible [grid-area:1/1]">
            {l}
          </span>
        ))}
        <span className="[grid-area:1/1]">
          {Array.from(line).slice(0, at.chars).join("")}
          <span className="p-caret" />
        </span>
      </span>
    </>
  );
}
