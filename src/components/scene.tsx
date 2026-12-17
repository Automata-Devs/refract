import { cn } from "@/lib/cn";

const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";

/**
 * Layered backdrop that glass panes refract: drifting light fields, a faint grid and film grain.
 * Pure CSS, fixed behind content, decorative only.
 */
export function Scene({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950",
        className,
      )}
    >
      <div className="absolute -top-[20%] left-[8%] size-[55vmax] animate-drift rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_22%,transparent),transparent)] blur-3xl" />
      <div className="absolute top-[30%] -right-[18%] size-[50vmax] animate-drift rounded-full bg-[radial-gradient(closest-side,rgb(90_140_255/0.16),transparent)] blur-3xl [animation-delay:-9s]" />
      <div className="absolute -bottom-[30%] left-[20%] size-[45vmax] animate-drift rounded-full bg-[radial-gradient(closest-side,rgb(255_107_74/0.10),transparent)] blur-3xl [animation-delay:-17s]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.025)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_50%_30%,black,transparent_75%)] bg-size-[56px_56px]" />
      <div
        className="absolute inset-0 opacity-[0.12] mix-blend-overlay"
        style={{ backgroundImage: grain }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(7_8_10/0.85))]" />
    </div>
  );
}
