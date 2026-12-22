"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { ProfileBackground } from "@/components/profile/profile-background";
import { ProfileEffects } from "@/components/profile/profile-effects";
import { bleedsToEdge, ProfileView, type ProfileViewData } from "@/components/profile/profile-view";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";

/** The editor screen that has the settings for a part of the page. */
export type Screen = "profile" | "links" | "appearance";
export function screenOf(what: string): Screen {
  if (what.startsWith("block:") || what === "socials") return "links";
  return what === "background" || what === "banner" ? "appearance" : "profile";
}

/**
 * Fades the preview from one look to the next, where the browser can. A page with several
 * previews passes the one that changes: only one element at a time may carry the name.
 */
export function fadeLook(change: () => void, only?: HTMLElement | null) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || !document.startViewTransition) return change();
  if (!only) return void document.startViewTransition(() => flushSync(change));
  only.classList.add("page-preview");
  document
    .startViewTransition(() => flushSync(change))
    .finished.finally(() => only.classList.remove("page-preview"));
}

const PHONE = 375;
const DESKTOP = 1180;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** How much to shrink a page of `width` pixels so it fills the element. */
function useFit(width: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.clientWidth && setZoom(el.clientWidth / width);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [width]);
  return { ref, zoom };
}

/**
 * The public page inside a frame, laid out at a real phone or desktop width and scaled to fit.
 * Links are inert and nothing is recorded. With `onPick`, clicking a part of the page reports
 * what it is ("name", "block:…"), so the editor can open its settings.
 */
export function Preview({
  data,
  device = "phone",
  className,
  scroll = true,
  onPick,
  selected,
  play,
}: {
  data: ProfileViewData;
  device?: "phone" | "desktop";
  className?: string;
  /** Lets the frame scroll; off for thumbnails that only show the top of the page. */
  scroll?: boolean;
  onPick?: (what: string) => void;
  /** The part being edited: outlined, and scrolled into view. */
  selected?: string | null;
  /** Changes when the page's entrance should play once. */
  play?: number;
}) {
  const { theme } = data;
  const phone = device === "phone";
  const { ref, zoom } = useFit(phone ? PHONE : DESKTOP);
  const view = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = view.current;
    if (!box || !selected) return;
    const el = box.querySelector<HTMLElement>(`[data-edit="${CSS.escape(selected)}"]`);
    if (!el) return;
    el.setAttribute("data-editing", "");
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (a.top < b.top + 24 || a.bottom > b.bottom - 24) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      box.scrollBy({
        top: (a.top - b.top - b.height / 3) / (zoom ?? 1),
        behavior: still ? "auto" : "smooth",
      });
    }
    return () => el.removeAttribute("data-editing");
  }, [selected, zoom, data.blocks]);

  function pick(e: MouseEvent) {
    if (!onPick) return;
    const what = (e.target as Element).closest<HTMLElement>("[data-edit]")?.dataset.edit;
    e.preventDefault();
    e.stopPropagation();
    onPick(what ?? "background");
  }

  return (
    <div
      ref={ref}
      style={themeVars(theme)}
      className={cn(
        "relative isolate overflow-hidden border border-white/12 bg-ink-900",
        phone
          ? "rounded-[2.25rem] ring-4 ring-ink-950 ring-offset-1 ring-offset-white/15"
          : "aspect-[16/11] rounded-xl",
        className,
      )}
    >
      <ProfileBackground theme={theme} contained />
      {theme.motion && theme.effects.particles !== "none" ? (
        <ProfileEffects effects={theme.effects} accent={theme.accent} contained />
      ) : null}
      <div
        ref={view}
        onClickCapture={onPick ? pick : undefined}
        data-pickable={onPick || selected ? "" : undefined}
        className={cn(
          "relative h-full",
          scroll ? "overflow-y-auto overscroll-contain" : "overflow-hidden",
          scroll && phone && "max-h-[calc(100dvh-8.5rem)]",
          // Before it's measured there's no right size to show yet.
          zoom === null && "invisible",
        )}
      >
        <div
          style={{ zoom: zoom ?? 1 }}
          className={cn("pb-8", !bleedsToEdge(theme) && (phone ? "px-3 pt-10" : "px-6 pt-14"))}
        >
          <ProfileView key={play} preview animate={!!play} data={data} />
        </div>
      </div>
    </div>
  );
}

/**
 * A small still of a page, for picking between looks. Drawn only once it's near the screen, and
 * without blur or motion, so a whole library of them stays quick.
 */
export function MiniPage({ data, className }: { data: ProfileViewData; className?: string }) {
  const { theme } = data;
  const { ref, zoom } = useFit(PHONE);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: "300px",
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [near, ref]);
  const still = {
    ...theme,
    motion: false,
    effects: { ...theme.effects, particles: "none" as const },
  };
  return (
    <div
      ref={ref}
      inert
      aria-hidden
      data-mini=""
      style={themeVars(still)}
      className={cn(
        "relative isolate aspect-[3/4] overflow-hidden bg-ink-900 text-left",
        className,
      )}
    >
      {near ? (
        <>
          <ProfileBackground theme={still} contained />
          {zoom ? (
            <div
              className={cn(
                "absolute top-0 left-0 origin-top-left",
                !bleedsToEdge(theme) && "px-3 pt-8",
              )}
              style={{ width: PHONE, transform: `scale(${zoom})` }}
            >
              <ProfileView preview data={{ ...data, theme: still, id: undefined }} />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
