"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ChatEvent } from "@/lib/validation/chat";

type Listener = (e: ChatEvent) => void;
type Live = { live: boolean; subscribe: (fn: Listener) => () => void };

const LiveContext = createContext<Live>({ live: false, subscribe: () => () => {} });

/** The live chat connection, when there is one. Screens fall back to checking every few seconds. */
export const useChatLive = () => useContext(LiveContext);

/**
 * Keeps one WebSocket per tab to the user's ChatHub while the tab is visible, reconnecting with
 * backoff. Events for the chat that's open go to its listener; anything else (a new message
 * elsewhere, a request) refreshes the sidebar badge and the inbox.
 */
export function ChatLiveProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [live, setLive] = useState(false);
  const listeners = useRef(new Set<Listener>());
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  const [api] = useState<Live>(() => ({
    live: false,
    subscribe: (fn) => {
      listeners.current.add(fn);
      return () => listeners.current.delete(fn);
    },
  }));

  useEffect(() => {
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    const refreshSoon = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => router.refresh(), 600);
    };

    async function connect() {
      if (stopped || ws || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/chat/ticket", { cache: "no-store" });
        const body = (await res.json()) as { live?: boolean; ticket?: string };
        if (!body.live || !body.ticket || stopped) return; // no live chat here (local, tests)
        const url = new URL("/api/chat/socket", location.href);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        url.searchParams.set("t", body.ticket);
        const socket = new WebSocket(url);
        ws = socket;
        socket.onopen = () => {
          retry = 0;
          setLive(true);
          ping = setInterval(() => socket.send("ping"), 30_000);
        };
        socket.onmessage = (m) => {
          if (m.data === "pong") return;
          let event: ChatEvent;
          try {
            event = JSON.parse(String(m.data)) as ChatEvent;
          } catch {
            return;
          }
          listeners.current.forEach((fn) => fn(event));
          const openChat =
            "conversationId" in event &&
            path.current === `/dashboard/messages/${event.conversationId}`;
          if (event.type === "inbox" || (event.type === "message" && !openChat)) refreshSoon();
        };
        socket.onclose = () => {
          clearInterval(ping);
          ws = null;
          setLive(false);
          if (stopped) return;
          retry = Math.min(retry + 1, 6);
          retryTimer = setTimeout(connect, 1000 * 2 ** retry);
        };
      } catch {
        retry = Math.min(retry + 1, 6);
        retryTimer = setTimeout(connect, 1000 * 2 ** retry);
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") void connect();
    };
    void connect();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(refreshTimer);
      clearInterval(ping);
      document.removeEventListener("visibilitychange", onVisibility);
      ws?.close(1000);
    };
  }, [router]);

  return <LiveContext.Provider value={{ ...api, live }}>{children}</LiveContext.Provider>;
}
