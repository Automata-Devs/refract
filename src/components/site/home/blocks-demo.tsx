"use client";

import { useState } from "react";
import type { ProfileViewData } from "@/components/profile/types";
import { Preview } from "@/components/profile/preview";
import { cn } from "@/lib/cn";

export type BlockNote = { id: string; title: string; text: string };

/** A page with some of everything on it. Picking a kind of block shows where it sits. */
export function BlocksDemo({ data, notes }: { data: ProfileViewData; notes: BlockNote[] }) {
  const [open, setOpen] = useState(0);
  const { id } = notes[open];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
      <ul className="border-t border-ink-950/15">
        {notes.map((n, i) => (
          <li key={n.id} className="border-b border-ink-950/15">
            <button
              type="button"
              aria-expanded={i === open}
              aria-controls={`about-${n.id}`}
              onClick={() => setOpen(i)}
              className={cn(
                "w-full py-4 text-left font-display text-3xl leading-none tracking-tight outline-ink-950 transition-colors sm:text-[2.5rem]",
                i === open ? "text-ink-950" : "text-ink-950/60 hover:text-ink-950",
              )}
            >
              {n.title}
            </button>
            <div
              id={`about-${n.id}`}
              className={cn(
                "grid transition-[grid-template-rows] duration-300 ease-(--ease-out-quint) motion-reduce:transition-none",
                i === open ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
              )}
            >
              <p className="max-w-lg overflow-hidden text-ink-950/75">
                <span className="block pb-5">{n.text}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div inert className="order-first mx-auto w-full max-w-[22rem] lg:order-none">
        <Preview
          data={data}
          selected={id === "status" || id === "socials" ? id : `block:${id}`}
          className="h-[20rem] rounded-3xl border-ink-950/20 ring-0 ring-offset-0 lg:h-[38rem] [&>:last-child]:max-h-none"
        />
      </div>
    </div>
  );
}
