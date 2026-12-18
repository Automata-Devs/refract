"use client";

import { Music2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { Presence } from "@/lib/presence";

const STATUS = {
  online: { label: "Online", color: "#3ba55d" },
  idle: { label: "Away", color: "#faa81a" },
  dnd: { label: "Do not disturb", color: "#ed4245" },
  offline: { label: "Offline", color: "#80848e" },
} as const;

const POLL_MS = 30_000;

/** Live Discord status and now playing, polled from our own API while the tab is visible. */
export function LivePresence({
  profileId,
  preview,
  align,
}: {
  profileId: string;
  preview: boolean;
  align: "center" | "left";
}) {
  const [data, setData] = useState<Presence | null>(null);

  useEffect(() => {
    if (preview) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      if (document.visibilityState === "visible") {
        const res = await fetch(`/api/presence/${profileId}`).catch(() => null);
        if (res?.ok && !stopped) setData((await res.json()) as Presence);
      }
      if (!stopped) timer = setTimeout(load, POLL_MS);
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [profileId, preview]);

  const shown: Presence | null = preview
    ? { discord: { status: "online", activity: "Live status shows here" }, music: null }
    : data;
  if (!shown || (!shown.discord && !shown.music)) return null;
  const s = shown.discord ? STATUS[shown.discord.status] : null;

  return (
    <div
      className={cn(
        "mt-4 flex max-w-full flex-col gap-1.5 text-[0.8125em]",
        align === "left" ? "items-start" : "items-center",
      )}
      aria-live="polite"
    >
      {s ? (
        <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-(--p-border) bg-(--p-item) px-3 py-1 text-(--p-muted)">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ background: s.color }}
            aria-hidden
          />
          <span className="font-medium text-(--p-text)">{s.label}</span>
          {shown.discord?.activity ? (
            <span className="truncate">· {shown.discord.activity}</span>
          ) : null}
          <span className="sr-only">on Discord</span>
        </p>
      ) : null}
      {shown.music ? (
        <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-(--p-border) bg-(--p-item) px-3 py-1 text-(--p-muted)">
          <Music2
            className="size-3.5 shrink-0 text-(--accent) motion-safe:animate-pulse"
            aria-hidden
          />
          <span className="sr-only">Listening to</span>
          {shown.music.url ? (
            <a
              href={shown.music.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="truncate hover:text-(--p-text) hover:underline"
            >
              <span className="font-medium text-(--p-text)">{shown.music.title}</span> ·{" "}
              {shown.music.artist}
            </a>
          ) : (
            <span className="truncate">
              <span className="font-medium text-(--p-text)">{shown.music.title}</span> ·{" "}
              {shown.music.artist}
            </span>
          )}
          <span className="shrink-0 text-(--p-faint)">
            {shown.music.source === "spotify" ? "Spotify" : "Last.fm"}
          </span>
        </p>
      ) : null}
    </div>
  );
}
