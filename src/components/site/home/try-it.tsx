"use client";

import { ArrowRight, Shuffle, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { fadeLook, Preview } from "@/components/profile/preview";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { onRadioKeys } from "@/components/ui/radio-keys";
import { SHOWCASE } from "@/config/showcase";
import { cn } from "@/lib/cn";
import { withoutPlus } from "@/lib/plus";
import { refractions } from "@/lib/refract";
import type { Theme } from "@/lib/validation/theme";
import { USERNAME_MAX } from "@/lib/validation/username-length";

const PER_TURN = 3;

/** "Zoë Martín" → "zoemartin" */
const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, USERNAME_MAX);

/** A small working editor: type a name, say what you make, and press until it looks like you. */
export function TryIt({ host, cta }: { host: string; cta: string }) {
  const [name, setName] = useState("");
  const [line, setLine] = useState("");
  const [who, setWho] = useState(3);
  const [looks, setLooks] = useState<Theme[]>([]);
  const [turn, setTurn] = useState(0);
  const phone = useRef<HTMLDivElement>(null);

  const sample = SHOWCASE[who];
  const own = name.trim();
  const slug = slugOf(own);
  // The free version of the starting look, as promised next to it.
  const theme = looks.at(-1) ?? withoutPlus(sample.data.theme);
  const data = {
    ...sample.data,
    slug: slug || sample.data.slug,
    displayName: own || sample.data.displayName,
    bio: line.trim() || sample.data.bio,
    // Someone else's face next to your name would be odd.
    avatarKey: own ? null : sample.data.avatarKey,
    theme,
  };

  function refract() {
    const next = refractions(theme, Math.floor(turn / PER_TURN), {
      plus: false,
      photo: !!data.avatarKey,
    })[turn % PER_TURN];
    const change = () => {
      setLooks((l) => [...l, { ...next.theme, motion: false }].slice(-20));
      setTurn((t) => t + 1);
    };
    // On a phone the page starts out below the button. Bring it into view the first time; fading
    // it while the screen scrolls would tear, so that time it just changes.
    const el = phone.current;
    if (el && el.getBoundingClientRect().bottom > innerHeight + 24) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      change();
      el.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    } else fadeLook(change, el);
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:items-center lg:gap-16">
      <div>
        <h2 className="font-display text-5xl leading-[0.98] tracking-tight text-balance sm:text-6xl">
          Try it with your name on it
        </h2>
        <p className="mt-4 text-pretty text-ink-300">
          Press the button until it looks like you. Every look here comes with a free account, and
          nothing you type leaves this page.
        </p>
        <div className="mt-8 grid gap-4">
          <Field
            label="Your name"
            value={name}
            maxLength={40}
            autoComplete="off"
            placeholder={sample.data.displayName}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            label="One line about you"
            value={line}
            maxLength={120}
            autoComplete="off"
            placeholder={sample.data.bio}
            onChange={(e) => setLine(e.target.value)}
          />
          <div>
            <p id="try-who" className="mb-1.5 text-sm font-medium text-ink-200">
              What the page is for
            </p>
            <div
              role="radiogroup"
              aria-labelledby="try-who"
              onKeyDown={onRadioKeys}
              className="flex flex-wrap gap-1.5"
            >
              {SHOWCASE.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={i === who}
                  tabIndex={i === who ? 0 : -1}
                  onClick={() =>
                    fadeLook(() => {
                      setWho(i);
                      setLooks([]);
                    }, phone.current)
                  }
                  className={cn(
                    "min-h-10 rounded-lg px-3 text-sm transition-colors",
                    i === who
                      ? "bg-ink-100 font-medium text-ink-950"
                      : "bg-ink-800 text-ink-300 hover:text-ink-100",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Button size="lg" onClick={refract}>
            <Shuffle className="size-5" aria-hidden />
            Refract it
          </Button>
          <Button
            size="lg"
            variant="ghost"
            disabled={!looks.length}
            onClick={() => fadeLook(() => setLooks((l) => l.slice(0, -1)), phone.current)}
          >
            <Undo2 className="size-5" aria-hidden />
            Back
          </Button>
        </div>
        {slug ? (
          <p className="mt-6">
            <Link
              href={`/signup?username=${slug}`}
              className={buttonClass({ variant: "glass" }, "max-w-full")}
            >
              <span className="truncate">
                {cta} {host}/{slug}
              </span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
          </p>
        ) : null}
      </div>

      <div inert className="relative mx-auto w-full max-w-sm sm:max-w-none lg:pb-16">
        <Preview data={data} device="desktop" scroll={false} className="hidden w-[88%] sm:block" />
        <div
          ref={phone}
          className="scroll-my-6 sm:absolute sm:-right-1 sm:-bottom-10 sm:w-[13rem] lg:bottom-0 lg:w-[15rem]"
        >
          <Preview
            data={data}
            scroll={false}
            className="h-[34rem] w-full sm:h-[26rem] sm:rounded-[1.5rem] lg:h-[30rem]"
          />
        </div>
      </div>
    </div>
  );
}
