import { cn } from "@/lib/cn";

export type GlassIconData = {
  /** Stroked outlines. */
  s: readonly string[];
  /** The glass behind the strokes: a quiet tint, or the accent on the current screen. */
  g: readonly string[];
  /** Solid dots. */
  d: readonly (readonly [number, number])[];
};

/**
 * One of Refract's own icons. Takes its colour from `currentColor`; inside a link marked
 * `aria-current="page"` its glass fills with the accent (see globals.css).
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
