import type { LAYOUTS } from "@/lib/validation/theme";

/** Names and one-line descriptions of the page layouts. */
export const LAYOUT_INFO: Record<(typeof LAYOUTS)[number], { name: string; hint: string }> = {
  card: { name: "Card", hint: "Everything in one pane" },
  inline: { name: "Inline", hint: "Compact, photo beside name" },
  bento: { name: "Bento", hint: "Profile and link tiles" },
  split: { name: "Split", hint: "Side by side on wide screens" },
  full: { name: "Open", hint: "No pane, just the page" },
  minimal: { name: "Minimal", hint: "Text links, no buttons" },
  poster: { name: "Poster", hint: "A huge name, big links" },
  cover: { name: "Cover", hint: "Your picture fills the top" },
  index: { name: "Index", hint: "Tidy rows, like a document" },
};

/** A tiny drawing of each layout. */
export function LayoutSketch({ layout }: { layout: (typeof LAYOUTS)[number] }) {
  const pane = "fill-white/[0.06] stroke-white/15";
  const bar = "fill-white/25";
  const accent = "fill-(--accent)";
  return (
    <svg viewBox="0 0 64 44" aria-hidden className="h-auto w-full">
      {layout === "card" ? (
        <>
          <rect x="18" y="3" width="28" height="38" rx="4" className={pane} />
          <circle cx="32" cy="11" r="3.5" className={accent} />
          <rect x="24" y="18" width="16" height="2" rx="1" className={bar} />
          {[24, 29, 34].map((y) => (
            <rect key={y} x="22" y={y} width="20" height="3.5" rx="1.5" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "inline" ? (
        <>
          <rect x="15" y="5" width="34" height="34" rx="4" className={pane} />
          <circle cx="23" cy="13" r="3.5" className={accent} />
          <rect x="29" y="10.5" width="14" height="2" rx="1" className={bar} />
          <rect x="29" y="14.5" width="9" height="1.5" rx="0.75" className={bar} />
          {[21, 26, 31].map((y) => (
            <rect key={y} x="19" y={y} width="26" height="3.5" rx="1.5" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "bento" ? (
        <>
          <rect x="6" y="6" width="18" height="32" rx="3" className={pane} />
          <circle cx="15" cy="14" r="3.5" className={accent} />
          <rect x="10" y="21" width="10" height="2" rx="1" className={bar} />
          {[
            [27, 6],
            [44, 6],
            [27, 23],
            [44, 23],
          ].map(([x, y]) => (
            <rect key={`${x}${y}`} x={x} y={y} width="14" height="14" rx="3" className={pane} />
          ))}
        </>
      ) : null}
      {layout === "split" ? (
        <>
          <rect x="6" y="6" width="52" height="32" rx="4" className={pane} />
          <circle cx="18" cy="16" r="4" className={accent} />
          <rect x="12" y="24" width="12" height="2" rx="1" className={bar} />
          {[12, 18, 24].map((y) => (
            <rect key={y} x="31" y={y} width="21" height="3.5" rx="1.5" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "full" ? (
        <>
          <circle cx="32" cy="10" r="4" className={accent} />
          <rect x="24" y="17" width="16" height="2" rx="1" className={bar} />
          {[23, 29, 35].map((y) => (
            <rect key={y} x="16" y={y} width="32" height="4" rx="2" className={pane} />
          ))}
        </>
      ) : null}
      {layout === "minimal" ? (
        <>
          <circle cx="32" cy="10" r="4" className={accent} />
          <rect x="24" y="17" width="16" height="2" rx="1" className={bar} />
          {[24, 30, 36].map((y) => (
            <rect key={y} x="22" y={y} width="20" height="1" rx="0.5" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "poster" ? (
        <>
          <circle cx="11" cy="7" r="2.5" className={accent} />
          <rect x="8" y="12" width="48" height="6" rx="1" className={bar} />
          <rect x="8" y="20" width="34" height="6" rx="1" className={bar} />
          {[31, 36, 41].map((y) => (
            <rect key={y} x="8" y={y} width="48" height="0.9" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "cover" ? (
        <>
          <path d="M18 4a2 2 0 0 1 2-2h24a2 2 0 0 1 2 2v17H18z" className={accent} opacity="0.75" />
          <rect x="21" y="18" width="18" height="4" rx="1" className="fill-white/80" />
          {[27, 32, 37].map((y) => (
            <rect key={y} x="21" y={y} width="22" height="3.5" rx="1.5" className={bar} />
          ))}
        </>
      ) : null}
      {layout === "index" ? (
        <>
          <circle cx="10.5" cy="8.5" r="2.5" className={accent} />
          <rect x="16" y="7.5" width="16" height="2" rx="1" className={bar} />
          {[17, 30].map((y) => (
            <g key={y}>
              <rect x="8" y={y - 3} width="48" height="0.6" className={bar} />
              <rect x="8" y={y} width="9" height="2" rx="1" className={bar} />
              {[0, 4].map((d) => (
                <rect key={d} x="24" y={y + d} width="32" height="1.6" rx="0.8" className={bar} />
              ))}
            </g>
          ))}
        </>
      ) : null}
    </svg>
  );
}
