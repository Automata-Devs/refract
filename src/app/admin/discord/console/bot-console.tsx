"use client";

import { ArrowDownToLine, Pause, Play, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ConsoleLine } from "@/server/discord-bot";
import { clearConsole, readBotConsole } from "../actions";

type Level = ConsoleLine["level"];
const LEVELS: { id: Level; label: string; dot: string; text: string }[] = [
  { id: "info", label: "Info", dot: "bg-sky-400", text: "text-sky-300" },
  { id: "warn", label: "Warnings", dot: "bg-amber-400", text: "text-amber-300" },
  { id: "error", label: "Errors", dot: "bg-rose-400", text: "text-rose-300" },
];
const POLL_MS = 3000;
const KEEP = 2000;

const time = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** The bot's console: newest at the bottom like a terminal, updating while it's open. */
export function BotConsole({
  initial,
  online,
  tag,
}: {
  initial: ConsoleLine[];
  online: boolean;
  tag: string | null;
}) {
  // Kept newest first, as the bot sends them; shown oldest first.
  const [lines, setLines] = useState(initial);
  const [levels, setLevels] = useState<Level[]>(["info", "warn", "error"]);
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [paused, setPaused] = useState(false);
  const [follow, setFollow] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [olderDone, setOlderDone] = useState(initial.length < 200);
  const box = useRef<HTMLDivElement>(null);
  const newest = lines[0]?.id ?? 0;

  useEffect(() => {
    if (paused) return;
    let stop = false;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const res = await readBotConsole({ after: newest });
      if (stop) return;
      if (!res.ok) return setFailed(res.error);
      setFailed(null);
      if (res.lines.length) setLines((old) => [...res.lines, ...old].slice(0, KEEP));
    }, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [paused, newest]);

  const sources = useMemo(() => [...new Set(lines.map((l) => l.source))].sort(), [lines]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines
      .filter(
        (l) =>
          levels.includes(l.level) &&
          (!source || l.source === source) &&
          (!q || l.message.toLowerCase().includes(q) || l.source.toLowerCase().includes(q)),
      )
      .reverse();
  }, [lines, levels, source, query]);
  const counts = useMemo(() => {
    const c: Record<Level, number> = { info: 0, warn: 0, error: 0 };
    for (const l of lines) c[l.level]++;
    return c;
  }, [lines]);

  // Stay at the bottom while following, like a terminal.
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [shown, follow]);

  const loadOlder = async () => {
    const oldest = lines[lines.length - 1]?.id;
    if (!oldest) return;
    const res = await readBotConsole({ before: oldest });
    if (!res.ok) return toast.error(res.error);
    if (res.lines.length < 200) setOlderDone(true);
    setFollow(false);
    setLines((old) => [...old, ...res.lines]);
  };

  const download = () => {
    const text = [...lines]
      .reverse()
      .map(
        (l) =>
          `${new Date(l.at).toISOString()} ${l.level.toUpperCase().padEnd(5)} [${l.source}] ${l.message}`,
      )
      .join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `refract-bot-console-${new Date().toISOString().slice(0, 10)}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Console" className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-2 flex items-center gap-2 text-sm text-ink-300">
          <span
            aria-hidden
            className={cn("size-2.5 rounded-full", online ? "bg-emerald-400" : "bg-ink-500")}
          />
          {online ? `Online as ${tag ?? "the bot"}` : "Offline"}
          {paused ? " · paused" : " · live"}
        </span>
        <div role="group" aria-label="Levels" className="flex flex-wrap gap-1">
          {LEVELS.map((l) => {
            const on = levels.includes(l.id);
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => setLevels(on ? levels.filter((x) => x !== l.id) : [...levels, l.id])}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                  on
                    ? "border-white/20 bg-white/[0.08] text-ink-100"
                    : "border-white/10 text-ink-400 hover:text-ink-200",
                )}
              >
                <span aria-hidden className={cn("size-1.5 rounded-full", l.dot)} />
                {l.label}
                <span className="text-ink-400 tabular-nums">{counts[l.id]}</span>
              </button>
            );
          })}
        </div>
        <label className="sr-only" htmlFor="console-source">
          Source
        </label>
        <select
          id="console-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-8 rounded-lg border border-white/10 bg-ink-850 px-2 text-xs text-ink-100"
        >
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="relative min-w-40 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search the console"
            placeholder="Search"
            className="h-8 w-full rounded-lg border border-white/10 bg-white/[0.03] pr-2 pl-8 text-xs text-ink-100 placeholder:text-ink-400"
          />
        </div>
        <Button size="sm" variant="glass" onClick={() => setPaused((p) => !p)}>
          {paused ? (
            <Play className="size-3.5" aria-hidden />
          ) : (
            <Pause className="size-3.5" aria-hidden />
          )}
          {paused ? "Resume" : "Pause"}
        </Button>
        <Button size="sm" variant="glass" onClick={download} disabled={!lines.length}>
          <ArrowDownToLine className="size-3.5" aria-hidden />
          Download
        </Button>
        <Button
          size="sm"
          variant="glass"
          disabled={!lines.length}
          onClick={async () => {
            if (!window.confirm("Clear the whole console? This can't be undone.")) return;
            const res = await clearConsole();
            if (!res.ok) return toast.error(res.error);
            setLines([]);
            setOlderDone(true);
            toast.success("Console cleared.");
          }}
        >
          <Trash2 className="size-3.5" aria-hidden />
          Clear
        </Button>
      </div>
      {failed ? <p className="text-xs text-rose-300">Live updates stopped: {failed}</p> : null}
      <div
        ref={box}
        tabIndex={0}
        role="log"
        aria-live={paused ? "off" : "polite"}
        aria-label="Bot console output"
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
        }}
        className="h-[min(70vh,44rem)] overflow-y-auto rounded-(--radius-card) border border-white/10 bg-black/60 p-3 font-mono text-xs leading-relaxed"
      >
        {!olderDone && lines.length ? (
          <button
            type="button"
            onClick={loadOlder}
            className="mb-2 w-full rounded-lg border border-white/10 py-1.5 text-ink-300 hover:bg-white/5"
          >
            Load older lines
          </button>
        ) : null}
        {shown.length === 0 ? (
          <p className="py-10 text-center text-ink-400">
            {lines.length ? "No lines match these filters." : "Nothing logged yet."}
          </p>
        ) : (
          <ol className="grid gap-0.5">
            {shown.map((l) => {
              const lvl = LEVELS.find((x) => x.id === l.level)!;
              return (
                <li
                  key={l.id}
                  className={cn(
                    "grid grid-cols-[auto_auto_1fr] gap-x-3 rounded px-1.5 py-0.5 hover:bg-white/[0.04]",
                    l.level === "error" && "bg-rose-500/[0.07]",
                  )}
                >
                  <time
                    dateTime={new Date(l.at).toISOString()}
                    className="text-ink-400 tabular-nums"
                  >
                    {time.format(l.at)}
                  </time>
                  <span className={cn("w-24 truncate", lvl.text)}>
                    <span className="sr-only">{lvl.label}: </span>
                    {l.source}
                  </span>
                  <span className="break-words whitespace-pre-wrap text-ink-100">{l.message}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {!follow ? (
        <button
          type="button"
          onClick={() => setFollow(true)}
          className="justify-self-center rounded-full border border-white/10 bg-ink-850 px-3 py-1 text-xs text-ink-200 hover:bg-white/5"
        >
          Jump to newest
        </button>
      ) : null}
    </section>
  );
}
