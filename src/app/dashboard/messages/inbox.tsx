"use client";

import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { ChatAvatar, PersonName, ShortTime, type Person } from "./chat-ui";

export type InboxItem = {
  id: string;
  person: Person;
  pending: boolean;
  last: { body: string; mine: boolean; deleted: boolean; createdAt: string } | null;
  unread: number;
};

function Preview({ item }: { item: InboxItem }) {
  if (!item.last) return <>No messages</>;
  const text = item.last.deleted ? "Message unsent" : item.last.body.replace(/\s+/g, " ");
  return (
    <>
      {item.last.mine ? <span className="text-ink-500">You: </span> : null}
      {text}
    </>
  );
}

function List({
  items,
  active,
  empty,
}: {
  items: InboxItem[];
  active: string | null;
  empty: ReactNode;
}) {
  if (!items.length)
    return <p className="px-4 py-10 text-center text-sm text-balance text-ink-400">{empty}</p>;
  return (
    <ul className="grid gap-0.5 p-2">
      {items.map((c) => {
        const unread = c.unread > 0;
        return (
          <li key={c.id}>
            <Link
              href={`/dashboard/messages/${c.id}`}
              aria-current={active === c.id ? "page" : undefined}
              className="group flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors hover:bg-white/[0.05] aria-[current=page]:bg-white/[0.08]"
            >
              <ChatAvatar person={c.person} ring={unread} />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm",
                      unread ? "text-ink-50 font-semibold" : "font-medium text-ink-100",
                    )}
                  >
                    <PersonName person={c.person} />
                  </span>
                  {c.last ? (
                    <ShortTime
                      iso={c.last.createdAt}
                      className="shrink-0 font-mono text-[0.6875rem] text-ink-400"
                    />
                  ) : null}
                </span>
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-[0.8125rem]",
                      unread ? "text-ink-100" : "text-ink-400",
                      c.last?.deleted && "italic",
                    )}
                  >
                    {c.pending ? <span className="text-ink-500">Request sent · </span> : null}
                    <Preview item={c} />
                  </span>
                  {unread ? (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums">
                      {c.unread > 99 ? "99+" : c.unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  ) : null}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Inbox beside the open chat on wide screens; on phones it's its own screen and hides while a
 * chat is open.
 */
export function MessagesFrame({
  chats,
  requests,
  children,
}: {
  chats: InboxItem[];
  requests: InboxItem[];
  children: ReactNode;
}) {
  const segments = useSelectedLayoutSegments();
  const active = segments[0] && segments[0] !== "new" ? segments[0] : null;
  const inChat = segments.length > 0;
  const [tab, setTab] = useState<"chats" | "requests">(
    active && requests.some((r) => r.id === active) ? "requests" : "chats",
  );
  const tabClass =
    "relative rounded-xl px-3 py-1.5 text-sm text-ink-300 transition-colors hover:text-ink-100 aria-selected:bg-white/10 aria-selected:text-ink-50";
  return (
    <div className="grid h-[calc(100dvh-7.5rem)] min-h-[28rem] grid-cols-[minmax(0,1fr)] gap-4 lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[20rem_minmax(0,1fr)]">
      <h1 className="sr-only">Messages</h1>
      <Glass
        as="section"
        aria-label="Inbox"
        className={cn("flex min-h-0 flex-col overflow-hidden", inChat && "hidden lg:flex")}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
          <p aria-hidden className="font-display text-3xl leading-none tracking-tight">
            Messages
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Inbox"
          className="mx-3 flex gap-1 rounded-2xl bg-black/20 p-1"
        >
          <button
            type="button"
            role="tab"
            id="tab-chats"
            aria-controls="panel-chats"
            aria-selected={tab === "chats"}
            onClick={() => setTab("chats")}
            className={cn(tabClass, "flex-1")}
          >
            Chats
          </button>
          <button
            type="button"
            role="tab"
            id="tab-requests"
            aria-controls="panel-requests"
            aria-selected={tab === "requests"}
            onClick={() => setTab("requests")}
            className={cn(tabClass, "flex flex-1 items-center justify-center gap-1.5")}
          >
            <span>Requests</span>
            {requests.length ? (
              <span className="rounded-full bg-(--accent) px-1.5 text-[0.6875rem] font-semibold text-ink-950 tabular-nums">
                {requests.length}
              </span>
            ) : null}
          </button>
        </div>
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {tab === "chats" ? (
            <List
              items={chats}
              active={active}
              empty={
                <>
                  No chats yet. Open someone&apos;s Refract page and press{" "}
                  <span className="text-ink-200">Message</span> to start one.
                </>
              }
            />
          ) : (
            <List
              items={requests}
              active={active}
              empty="No requests. When someone new messages you, it waits here until you accept."
            />
          )}
        </div>
      </Glass>
      <div className={cn("min-h-0", !inChat && "hidden lg:block")}>{children}</div>
    </div>
  );
}
