"use client";

import { useState, useSyncExternalStore } from "react";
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

/** The sample page with and without the paid extras, one at a time. */
export function PrismDemo({ name }: { name: string }) {
  const [plus, setPlus] = useState(true);
  return (
    <div className="mx-auto w-full max-w-[21rem]">
      <Page plus={plus} className="h-[36rem]" />
      <div
        role="radiogroup"
        aria-label="Show this page"
        onKeyDown={onRadioKeys}
        className="relative mt-5 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1"
      >
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={v === plus}
            tabIndex={v === plus ? 0 : -1}
            onClick={() => setPlus(v)}
            className={cn(
              "min-h-10 rounded-lg px-3 text-sm transition-colors",
              v === plus
                ? "bg-ink-100 font-medium text-ink-950"
                : "text-ink-300 hover:text-ink-100",
            )}
          >
            {v ? `With ${name}` : "Free"}
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-pretty text-ink-400">
        {plus
          ? "A video background, a glitching name and a bio that types itself."
          : "A new page, before you add your own colours, pictures and music."}
      </p>
    </div>
  );
}

/** Both pages next to each other. */
export function PrismCompare({ name }: { name: string }) {
  return (
    <div className="grid grid-cols-[0.82fr_1fr] items-end gap-5 sm:gap-10">
      <figure>
        <Page plus={false} className="aspect-[9/16] max-sm:rounded-[1.25rem]" />
        <figcaption className="mt-4 text-sm text-ink-400">Free, on day one</figcaption>
      </figure>
      <figure>
        <Page plus className="aspect-[9/16] max-sm:rounded-[1.25rem]" />
        <figcaption className="relative mt-4 flex items-center gap-1.5 text-sm font-medium">
          <BadgeArt badge="prism" className="size-4 shrink-0" />
          With {name}
        </figcaption>
      </figure>
    </div>
  );
}
