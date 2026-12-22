import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { isVideo, mediaUrl } from "@/lib/media";
import { halftoneLayers, patternStyle } from "@/lib/pattern";
import type { Theme } from "@/lib/validation/theme";

const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";

const blob = "absolute rounded-full blur-3xl";

/** Decorative page background for a profile. `contained` fills its parent instead of the viewport. */
export function ProfileBackground({
  theme,
  contained = false,
}: {
  theme: Theme;
  contained?: boolean;
}) {
  const light = theme.mode === "light";
  const base = light ? "#f5f4f0" : "#07080a";
  const bg = theme.background;
  const drift = theme.motion ? "animate-drift" : "";
  const style: CSSProperties =
    bg.type === "solid"
      ? { background: bg.color }
      : bg.type === "gradient"
        ? { background: `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})` }
        : bg.type === "pattern"
          ? patternStyle(bg)
          : { background: base };

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none -z-10 overflow-hidden",
        contained ? "absolute inset-0" : "fixed inset-0",
      )}
      style={style}
    >
      {bg.type === "scene" && bg.scene === "aurora" ? (
        <>
          <div
            className={cn(
              blob,
              drift,
              "-top-[20%] left-[5%] size-[60vmax] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_24%,transparent),transparent)]",
            )}
          />
          <div
            className={cn(
              blob,
              drift,
              "top-[35%] -right-[20%] size-[50vmax] bg-[radial-gradient(closest-side,rgb(90_140_255/0.16),transparent)] [animation-delay:-9s]",
            )}
          />
        </>
      ) : null}
      {bg.type === "scene" && bg.scene === "nebula" ? (
        <>
          <div
            className={cn(
              blob,
              drift,
              "-top-[10%] -left-[15%] size-[55vmax] bg-[radial-gradient(closest-side,rgb(124_92_255/0.22),transparent)]",
            )}
          />
          <div
            className={cn(
              blob,
              drift,
              "right-[-10%] bottom-[-25%] size-[60vmax] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_22%,transparent),transparent)] [animation-delay:-12s]",
            )}
          />
          <div className="absolute inset-0 [background-image:radial-gradient(1px_1px_at_20%_30%,white,transparent),radial-gradient(1px_1px_at_70%_20%,white,transparent),radial-gradient(1px_1px_at_40%_80%,white,transparent),radial-gradient(1.5px_1.5px_at_85%_65%,white,transparent),radial-gradient(1px_1px_at_10%_75%,white,transparent)] opacity-50" />
        </>
      ) : null}
      {bg.type === "scene" && bg.scene === "grid" ? (
        <>
          <div className="absolute inset-0 bg-[linear-gradient(color-mix(in_oklab,var(--accent)_14%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklab,var(--accent)_14%,transparent)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_50%_100%,black,transparent_70%)] bg-size-[44px_44px]" />
          <div
            className={cn(
              blob,
              "-bottom-[30%] left-1/2 size-[60vmax] -translate-x-1/2 bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_20%,transparent),transparent)]",
            )}
          />
        </>
      ) : null}
      {bg.type === "scene" && bg.scene === "dusk" ? (
        <div className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_110%,color-mix(in_oklab,var(--accent)_45%,transparent),transparent_60%),linear-gradient(180deg,transparent_40%,rgb(120_40_80/0.25))]" />
      ) : null}
      {bg.type === "media" ? (
        <>
          {isVideo(bg.key) ? (
            // Muted, looping and inline, so browsers allow it to play without a tap.
            <video
              src={mediaUrl(bg.key)}
              autoPlay={theme.motion}
              muted
              loop
              playsInline
              preload="metadata"
              className="absolute inset-0 size-full object-cover"
              style={{
                filter: bg.blur ? `blur(${bg.blur}px)` : undefined,
                scale: bg.blur ? 1.06 : undefined,
              }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaUrl(bg.key)}
              alt=""
              className="absolute inset-0 size-full object-cover"
              style={{
                filter: bg.blur ? `blur(${bg.blur}px)` : undefined,
                scale: bg.blur ? 1.06 : undefined,
              }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{ background: `rgb(0 0 0 / ${bg.dim / 100})` }}
          />
        </>
      ) : null}
      {bg.type === "pattern" && bg.pattern === "halftone"
        ? halftoneLayers(bg).map((layer, i) => (
            <div key={i} className="absolute inset-0" style={layer} />
          ))
        : null}
      {!light && bg.type !== "media" && bg.type !== "pattern" ? (
        <div
          className="absolute inset-0 opacity-[0.1] mix-blend-overlay"
          style={{ backgroundImage: grain }}
        />
      ) : null}
    </div>
  );
}
