"use client";

import { ProfileBackground } from "@/components/profile/profile-background";
import { ProfileEffects } from "@/components/profile/profile-effects";
import { ProfileView, type ProfileViewData } from "@/components/profile/profile-view";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";

/** The public page drawn inside a phone-shaped frame. Links are inert; nothing is recorded. */
export function Preview({
  data,
  className,
  scroll = true,
}: {
  data: ProfileViewData;
  className?: string;
  /** Lets the frame scroll; off for thumbnails that only show the top of the page. */
  scroll?: boolean;
}) {
  const { theme } = data;
  return (
    <div
      style={themeVars(theme)}
      className={cn(
        "relative isolate overflow-hidden rounded-[2.25rem] border border-white/10 shadow-[0_40px_80px_-40px_rgb(0_0_0/0.9)] ring-4 ring-ink-950/80 ring-offset-1 ring-offset-white/10",
        className,
      )}
    >
      <ProfileBackground theme={theme} contained />
      {theme.motion && theme.effects.particles !== "none" ? (
        <ProfileEffects effects={theme.effects} accent={theme.accent} contained />
      ) : null}
      <div
        className={cn(
          "h-full px-3 pt-8 pb-6",
          scroll ? "max-h-[calc(100dvh-6rem)] overflow-y-auto" : "overflow-hidden",
        )}
      >
        <ProfileView preview data={data} />
      </div>
      <span
        aria-hidden
        className="absolute top-2.5 left-1/2 h-1.5 w-16 -translate-x-1/2 rounded-full bg-black/50"
      />
    </div>
  );
}
