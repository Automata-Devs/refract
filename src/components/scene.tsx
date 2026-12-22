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
      data-scene
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950",
        className,
      )}
    >
      {/* One big glow from the top left and a softer one opposite; they overlap, so the colour fades
          across the whole screen instead of ending in a spot. */}
      <div className="absolute -top-[45%] -left-[25%] size-[110vmax] animate-drift rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_27%,transparent),color-mix(in_oklab,var(--accent)_14%,transparent)_50%,transparent)] mix-blend-screen blur-3xl" />
      <div className="absolute -right-[35%] -bottom-[55%] size-[110vmax] animate-drift rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_11%,transparent),color-mix(in_oklab,var(--accent)_5%,transparent)_50%,transparent)] mix-blend-screen blur-3xl [animation-delay:-9s]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.025)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_50%_30%,black,transparent_75%)] bg-size-[56px_56px]" />
      <div
        className="absolute inset-0 opacity-[0.12] mix-blend-overlay"
        style={{ backgroundImage: grain }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(7_8_10/0.5))]" />
    </div>
  );
}
