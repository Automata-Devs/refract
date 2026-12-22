"use client";

import { X } from "lucide-react";
import { siDiscord } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { socials } from "@/config/socials";
import { DISCORD_BANNER_KEY } from "@/lib/discord-banner";

/** The slim "join our Discord" bar at the top of Refract's own screens. Closing it lasts a month. */
export function DiscordBanner() {
  if (!socials.discord) return null;
  return (
    <aside
      aria-label="Discord server"
      className="discord-banner relative z-20 flex min-h-11 items-center justify-center gap-3 border-b border-white/[0.07] bg-[#5865f2]/20 py-1.5 pr-12 pl-4 text-sm text-ink-100"
    >
      <BrandIcon icon={siDiscord} className="size-4 shrink-0" />
      <p className="min-w-0">
        <span className="max-sm:hidden">News, help and early invites: </span>
        <a
          href={socials.discord}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline decoration-white/40 underline-offset-4 hover:decoration-current"
        >
          Join the Refract Discord<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
      <button
        type="button"
        aria-label="Close the Discord banner"
        onClick={() => {
          try {
            localStorage.setItem(DISCORD_BANNER_KEY, String(Date.now()));
          } catch {
            // Private mode: it stays closed until the page is reloaded.
          }
          document.documentElement.dataset.discordBanner = "off";
        }}
        className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-200 hover:bg-white/10 hover:text-ink-100"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
