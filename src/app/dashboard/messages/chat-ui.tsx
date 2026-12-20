"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { BadgeArt } from "@/components/profile/badges";
import { BADGES, type Badge } from "@/lib/validation/details";

export type Person = {
  id: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
  slug: string | null;
  /** Their highest badge that shows next to names. */
  badge: Badge | null;
};

/**
 * A name with their top badge after it. The name truncates; the badge always stays visible, with
 * its meaning as a tooltip and as its accessible name.
 */
export function PersonName({
  person,
  className,
  size = "sm",
}: {
  person: Pick<Person, "displayName" | "badge">;
  className?: string;
  size?: "sm" | "md";
}) {
  const b = person.badge;
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <span className="min-w-0 truncate">{person.displayName}</span>
      {b ? (
        <span
          role="img"
          aria-label={BADGES[b].label}
          title={BADGES[b].label}
          className="inline-grid shrink-0 place-items-center"
        >
          <BadgeArt
            badge={b}
            className={cn(
              "drop-shadow-[0_1px_2px_rgb(0_0_0/0.3)]",
              size === "md" ? "size-5" : "size-4",
            )}
          />
        </span>
      ) : null}
    </span>
  );
}

/** Rounded-square avatar; people without a photo get their initial on soft glass. */
export function ChatAvatar({
  person,
  size = "md",
  ring = false,
}: {
  person: Pick<Person, "displayName" | "avatarKey">;
  size?: "sm" | "md" | "lg";
  /** Accent ring: unread. */
  ring?: boolean;
}) {
  const box = {
    sm: "size-8 rounded-[0.7rem]",
    md: "size-11 rounded-[0.95rem]",
    lg: "size-16 rounded-[1.3rem]",
  }[size];
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center",
        box,
        ring &&
          "p-[2px] [background:conic-gradient(from_200deg,var(--accent),color-mix(in_oklab,var(--accent)_45%,white),var(--accent))]",
      )}
    >
      {person.avatarKey ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/media/${person.avatarKey}`}
          alt=""
          className={cn("size-full object-cover", box, ring && "border-2 border-ink-950")}
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            "grid size-full place-items-center bg-ink-800 bg-[radial-gradient(120%_120%_at_20%_10%,rgb(255_255_255/0.12),transparent_55%),radial-gradient(120%_120%_at_90%_90%,color-mix(in_oklab,var(--accent)_25%,transparent),transparent_60%)] font-display text-ink-100",
            box,
            ring && "border-2 border-ink-950",
            size === "lg" ? "text-2xl" : size === "md" ? "text-lg" : "text-sm",
          )}
        >
          {person.displayName.trim().charAt(0).toUpperCase() || "?"}
        </span>
      )}
    </span>
  );
}

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/** "now", "5m", "3h", "Mon", "12 Dec". Rendered after mount so server and browser agree. */
export function ShortTime({ iso, className }: { iso: string; className?: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const update = () => {
      const d = new Date(iso);
      const s = (Date.now() - d.getTime()) / 1000;
      setText(
        s < 60
          ? "now"
          : s < 3600
            ? `${Math.floor(s / 60)}m`
            : s < 86400
              ? `${Math.floor(s / 3600)}h`
              : s < 86400 * 6
                ? dayFmt.format(d)
                : dateFmt.format(d),
      );
    };
    update();
    const t = setInterval(update, 30_000);
    return () => clearInterval(t);
  }, [iso]);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}

export const clock = (iso: string) => timeFmt.format(new Date(iso));

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(d.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  }).format(d);
}

/** Plain text with web addresses turned into links that open safely in a new tab. */
export function MessageText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"']+)/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={p}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="break-all underline decoration-current/40 underline-offset-2 hover:decoration-current"
          >
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
