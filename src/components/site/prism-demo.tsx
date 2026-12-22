"use client";

import { useState } from "react";
import { Preview } from "@/components/profile/preview";
import { onRadioKeys } from "@/components/ui/radio-keys";
import { look, SHOWCASE } from "@/config/showcase";
import { cn } from "@/lib/cn";
import { withoutPlus } from "@/lib/plus";
import type { Theme } from "@/lib/validation/theme";

const kai = SHOWCASE.find((s) => s.id === "streaming")!.data;
const base = look("midnight");
const prism: Theme = {
  ...base,
  motion: true,
  font: "tech",
  style: { ...base.style, heading: "wide" },
  effects: { ...base.effects, name: "glitch", bio: "typewriter", particles: "fireflies" },
};
/** What the same page shows on a free account: the function live pages use, not a mock-up. */
const free = withoutPlus(prism);

/** One page with and without the paid extras. */
export function PrismDemo({ name }: { name: string }) {
  const [plus, setPlus] = useState(true);
  return (
    <div className="mx-auto w-full max-w-[21rem]">
      <div inert>
        <Preview
          data={{ ...kai, theme: plus ? prism : free }}
          scroll={false}
          className="h-[34rem]"
        />
      </div>
      <div
        role="radiogroup"
        aria-label="Show this page"
        onKeyDown={onRadioKeys}
        className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1"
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
    </div>
  );
}
