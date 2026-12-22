"use client";

import { useState } from "react";
import { ProfileBackground } from "@/components/profile/profile-background";
import { bleedsToEdge, ProfileView } from "@/components/profile/profile-view";
import { onRadioKeys } from "@/components/ui/radio-keys";
import { look, SHOWCASE } from "@/config/showcase";
import { billing } from "@/config/billing";
import { cn } from "@/lib/cn";
import { plusFeaturesIn } from "@/lib/plus";
import { TEMPLATES, themeVars } from "@/lib/themes";

const nameOf = (id: string) => TEMPLATES.find((t) => t.id === id)!.name;

/**
 * One made-up creator's page, split like light through a prism: every pane is the same page in
 * another look. Picking a pane opens it. These are the real page components, not pictures.
 */
export function Refracted() {
  const [who, setWho] = useState(0);
  const [open, setOpen] = useState(0);
  const { id: kind, data, looks } = SHOWCASE[who];

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div
        role="radiogroup"
        aria-label="Whose page"
        onKeyDown={onRadioKeys}
        className="flex [scrollbar-width:none] gap-1 overflow-x-auto px-5 lg:px-0"
      >
        {SHOWCASE.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={i === who}
            tabIndex={i === who ? 0 : -1}
            onClick={() => {
              setWho(i);
              setOpen(0);
            }}
            className={cn(
              "min-h-10 shrink-0 rounded-lg px-3 text-sm transition-colors",
              i === who ? "bg-ink-100 font-medium text-ink-950" : "text-ink-300 hover:text-ink-100",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-4 min-h-0 flex-1 overflow-hidden lg:pl-8">
        <div
          role="radiogroup"
          aria-label={`${data.displayName}'s page, in another look`}
          onKeyDown={onRadioKeys}
          className="mx-1 flex h-[27rem] gap-2 [--slant:-6deg] [--z:0.58] sm:mx-3 sm:h-[34rem] sm:[--z:0.85] lg:mx-0 lg:-mr-14 lg:h-full lg:min-h-[34rem] lg:gap-2.5 lg:[--z:0.8] xl:[--z:0.96]"
        >
          {looks.map((id, i) => {
            const theme = look(id);
            const active = i === open;
            return (
              <button
                key={kind + id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={nameOf(id)}
                tabIndex={active ? 0 : -1}
                onClick={() => setOpen(i)}
                style={{ ...themeVars(theme), "--i": i } as React.CSSProperties}
                className={cn(
                  "shard relative isolate min-w-0 cursor-pointer overflow-hidden rounded-lg text-left outline-offset-2",
                  active ? "grow-[7] basis-0 sm:grow-[4]" : "grow basis-0 hover:grow-[1.35]",
                )}
              >
                <span inert aria-hidden className="absolute inset-y-0 -right-12 -left-12 block">
                  <ProfileBackground theme={theme} contained />
                  <span className="absolute inset-0 flex justify-center">
                    <span
                      className={cn(
                        "block w-[375px] shrink-0",
                        !bleedsToEdge(theme) && "px-3 pt-8",
                      )}
                      style={{ zoom: "var(--z)" }}
                    >
                      <ProfileView preview data={{ ...data, theme }} />
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-4 px-5 text-sm text-ink-300 lg:pl-8">
        <span aria-live="polite">
          {data.displayName} in <span className="text-ink-100">{nameOf(looks[open])}</span>.
        </span>{" "}
        The person is made up, the page is real.
        {plusFeaturesIn(look(looks[open])).length ? ` This look uses ${billing.name}.` : null}
      </p>
    </div>
  );
}
