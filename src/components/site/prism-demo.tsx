"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BadgeArt } from "@/components/profile/badges";
import { Preview } from "@/components/profile/preview";
import { onRadioKeys } from "@/components/ui/radio-keys";
import { FREE_PAGE, PRISM_PAGE } from "@/config/plan-demo";
import { cn } from "@/lib/cn";

const CALM = "(prefers-reduced-motion: reduce)";
const onCalm = (tell: () => void) => {
  const query = matchMedia(CALM);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};

/** The sample page on one plan. The video and effects hold still for people who prefer that. */
function Page({ plus, className }: { plus: boolean; className?: string }) {
  const calm = useSyncExternalStore(
    onCalm,
    () => matchMedia(CALM).matches,
    () => true,
  );
  const page = plus ? PRISM_PAGE : FREE_PAGE;
  const data = calm ? { ...page, theme: { ...page.theme, motion: false } } : page;
  return (
    <div inert className="relative isolate">
      {plus ? (
        <div
          aria-hidden
          className="absolute -inset-4 -z-10 rounded-[3rem] bg-[linear-gradient(180deg,#7a3cff,#ff4f9a_55%,#ff9a4d)] opacity-35 blur-2xl"
        />
      ) : null}
      <Preview key={String(calm)} data={data} scroll={false} className={className} />
    </div>
  );
}

/**
 * The sample page with a switch between Free and Refract Prism. It's only drawn once it's close to
 * the screen, so a page it sits far down on doesn't load the video for nothing.
 */
export function PrismDemo({ name }: { name: string }) {
  const [plus, setPlus] = useState(true);
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: "400px",
    });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="mx-auto w-full max-w-[21rem]">
      <div
        role="radiogroup"
        aria-label="Show this page"
        onKeyDown={onRadioKeys}
        className="relative z-10 mb-6 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1"
      >
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={v === plus}
            tabIndex={v === plus ? 0 : -1}
            onClick={() => setPlus(v)}
            className={cn(
              "flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm transition-colors",
              v === plus
                ? "bg-ink-100 font-medium text-ink-950"
                : "text-ink-300 hover:text-ink-100",
            )}
          >
            {v ? (
              <>
                <BadgeArt badge="prism" className="size-4 shrink-0" />
                {name}
              </>
            ) : (
              "Free"
            )}
          </button>
        ))}
      </div>
      <div className="h-[36rem]">{near ? <Page plus={plus} className="h-[36rem]" /> : null}</div>
      <p className="relative mt-4 min-h-10 text-center text-sm text-pretty text-ink-300">
        {plus
          ? "A video background, a glitching name and a bio that types itself."
          : "A new page, before you add your own colours, pictures and music."}
      </p>
    </div>
  );
}
