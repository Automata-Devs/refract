"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Fired by the enter screen, inside the visitor's tap, so browsers allow audio to start. */
export const ENTER_EVENT = "refract:enter";

const time = (s: number) =>
  Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
    : "0:00";

/** Tap-to-play background music. Nothing loads until the visitor presses play. */
export function MusicPlayer({
  src,
  title,
  preview = false,
  playOnEnter = false,
}: {
  src: string;
  title: string;
  preview?: boolean;
  /** Start playing when the visitor taps the page's enter screen. */
  playOnEnter?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState({ now: 0, total: 0 });

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const update = () => setPos({ now: a.currentTime, total: a.duration });
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    a.addEventListener("timeupdate", update);
    a.addEventListener("loadedmetadata", update);
    a.addEventListener("pause", onPause);
    a.addEventListener("play", onPlay);
    return () => {
      a.removeEventListener("timeupdate", update);
      a.removeEventListener("loadedmetadata", update);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("play", onPlay);
    };
  }, []);

  useEffect(() => {
    if (!playOnEnter || preview) return;
    const play = () => void audio.current?.play().catch(() => undefined);
    window.addEventListener(ENTER_EVENT, play);
    return () => window.removeEventListener(ENTER_EVENT, play);
  }, [playOnEnter, preview]);

  const label = title || "Background music";
  const pct = pos.total ? (pos.now / pos.total) * 100 : 0;
  return (
    <div className="mt-4 flex w-full max-w-xs items-center gap-3 rounded-full border border-(--p-border) bg-(--p-item) py-1.5 pr-4 pl-1.5 text-left backdrop-blur-md">
      <button
        type="button"
        disabled={preview}
        onClick={() => {
          const a = audio.current!;
          if (a.paused) void a.play();
          else a.pause();
        }}
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-(--accent) text-(--on-accent) transition-transform enabled:active:scale-95"
      >
        {playing ? (
          <Pause className="size-4 fill-current" aria-hidden />
        ) : (
          <Play className="size-4 translate-x-px fill-current" aria-hidden />
        )}
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="mt-1 flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--p-text)_15%,transparent)]">
            <span className="block h-full bg-(--accent)" style={{ width: `${pct}%` }} />
          </span>
          <span className="font-mono text-[0.625rem] text-(--p-faint) tabular-nums">
            {time(pos.now)}
          </span>
        </span>
      </span>
      {/* preload="none": the file is fetched only after the visitor presses play. */}
      <audio ref={audio} src={src} preload="none" loop />
    </div>
  );
}
