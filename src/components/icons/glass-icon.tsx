import { cn } from "@/lib/cn";

export type GlassIconData = {
  /** Stroked outlines. */
  s: readonly string[];
  /** The glass behind the strokes: a quiet tint, or the spectrum on the current screen. */
  g: readonly string[];
  /** Solid dots. */
  d: readonly (readonly [number, number])[];
};

export const SPECTRUM_STOPS = [
  [0, "#ff6b8a"],
  [0.22, "#ffc24d"],
  [0.42, "#d4ff4f"],
  [0.62, "#4ff0b4"],
  [0.8, "#7cc4ff"],
  [1, "#a78bfa"],
] as const;

/**
 * One of Refract's own icons. Takes its colour from `currentColor`; inside a link marked
 * `aria-current="page"` its glass fills with the spectrum (see globals.css and SpectrumDefs).
 */
export function GlassIcon({ icon, className }: { icon: GlassIconData; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("glass-icon", className)} aria-hidden>
      {icon.g.map((d, i) => (
        <path
          key={`g${i}`}
          d={d}
          className="glass-icon-fill"
          fill="currentColor"
          fillOpacity={0.14}
        />
      ))}
      {icon.s.map((d, i) => (
        <path
          key={`s${i}`}
          d={d}
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {icon.d.map(([x, y], i) => (
        <circle key={`d${i}`} cx={x} cy={y} r={1.1} fill="currentColor" />
      ))}
    </svg>
  );
}

/**
 * The one spectrum gradient the current-screen icons point at. Rendered once per page, at zero
 * size rather than `display: none`, which would stop browsers from painting it.
 */
export function SpectrumDefs() {
  return (
    <svg
      width="0"
      height="0"
      className="pointer-events-none absolute"
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient
          id="refract-spectrum"
          gradientUnits="userSpaceOnUse"
          x1="3"
          y1="3"
          x2="21"
          y2="21"
        >
          {SPECTRUM_STOPS.map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
    </svg>
  );
}
