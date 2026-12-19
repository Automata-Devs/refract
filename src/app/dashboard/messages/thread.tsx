"use client";

import {
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Flag,
  Loader2,
  MoreHorizontal,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { TextareaField } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { MESSAGE_MAX, type ChatMessage } from "@/lib/validation/chat";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import {
  answerChatRequest,
  clearChat,
  fetchNewMessages,
  fetchOlderMessages,
  markChatRead,
  reportChatMessage,
  sendChatMessage,
  sendTyping,
  setBlocked,
  unsendChatMessage,
} from "./actions";
import { ChatAvatar, MessageText, PersonName, clock, dayLabel, type Person } from "./chat-ui";
import { useChatLive } from "./live";

type ThreadData = {
  id: string;
  person: Person;
  status: "request" | "accepted" | "declined";
  pending: boolean;
  incoming: boolean;
  blockedByMe: boolean;
  canSend: boolean;
  theirRead: number;
  messages: ChatMessage[];
  hasOlder: boolean;
};

const POLL_MS = 4000;
const GROUP_MS = 5 * 60_000;

/** False during the server render and hydration, true after: times use the reader's timezone. */
function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
const noopSubscribe = () => () => {};

// ---------------------------------------------------------------------------------------------

function Header({ person, menu }: { person: Person; menu?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-white/[0.06] px-3 py-3 sm:px-4">
      <Link
        href="/dashboard/messages"
        className="grid size-9 place-items-center rounded-xl text-ink-300 hover:bg-white/[0.06] hover:text-ink-100 lg:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden />
        <span className="sr-only">All messages</span>
      </Link>
      <ChatAvatar person={person} />
      <div className="min-w-0 flex-1">
        <h2 className="text-ink-50 font-medium">
          <PersonName person={person} />
        </h2>
        {person.slug ? (
          <Link
            href={`/${person.slug}`}
            target="_blank"
            className="block truncate font-mono text-xs text-ink-400 hover:text-ink-200"
          >
            @{person.username}
            <span className="sr-only"> (page opens in a new tab)</span>
          </Link>
        ) : (
          <p className="truncate font-mono text-xs text-ink-400">@{person.username}</p>
        )}
      </div>
      {menu}
    </div>
  );
}

/** A small popover menu; closes on Escape, outside clicks and after choosing. */
function Menu({
  label,
  items,
  align = "end",
  buttonClass,
}: {
  label: string;
  items: { label: string; icon?: React.ReactNode; danger?: boolean; onSelect: () => void }[];
  align?: "start" | "end";
  buttonClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "grid size-9 place-items-center rounded-xl text-ink-300 hover:bg-white/[0.06] hover:text-ink-100",
          buttonClass,
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden />
        <span className="sr-only">{label}</span>
      </button>
      {open ? (
        <ul
          id={id}
          className={cn(
            "absolute top-full z-30 mt-1 grid min-w-44 gap-0.5 rounded-2xl border border-white/10 bg-ink-900/95 p-1 shadow-[0_20px_50px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {items.map((it) => (
            <li key={it.label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.07]",
                  it.danger ? "text-danger" : "text-ink-100",
                )}
              >
                {it.icon}
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ConfirmDialog({
  dialog,
  title,
  description,
  confirm,
  danger,
  onConfirm,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  title: string;
  description: string;
  confirm: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}) {
  const titleId = useId();
  const [pending, setPending] = useState(false);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-ink-900 p-0 text-ink-100 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="grid gap-4 p-5">
        <h2 id={titleId} className="text-lg font-medium">
          {title}
        </h2>
        <p className="text-sm text-ink-300">{description}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant={danger ? "danger" : "primary"}
            disabled={pending}
            onClick={async () => {
              setPending(true);
              await onConfirm();
              setPending(false);
              dialog.current?.close();
            }}
          >
            {pending ? "Working…" : confirm}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

function ReportDialog({
  dialog,
  messageId,
  person,
  onDone,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  messageId: number | null;
  person: Person;
  onDone: (blocked: boolean) => void;
}) {
  const titleId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={() => {
        setSent(null);
        setError(null);
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-ink-900 p-0 text-ink-100 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      {sent ? (
        <div className="grid gap-4 p-5">
          <h2 id={titleId} className="text-lg font-medium">
            Report sent
          </h2>
          <p className="text-sm text-ink-300">
            Thanks. Our team will look at this message. Your reference is{" "}
            <span className="font-mono text-ink-100">{sent}</span>.
          </p>
          <Button size="sm" className="justify-self-end" onClick={() => dialog.current?.close()}>
            Done
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!messageId) return;
            const form = new FormData(e.currentTarget);
            const block = form.get("block") === "on";
            setPending(true);
            const res = await reportChatMessage({
              messageId,
              reason: form.get("reason") as ReportReason,
              details: String(form.get("details") ?? ""),
              block,
            });
            setPending(false);
            if (!res.ok) return setError(res.error);
            setSent(res.message ?? "");
            onDone(block);
          }}
        >
          <h2 id={titleId} className="text-lg font-medium">
            Report this message
          </h2>
          <p className="text-sm text-ink-300">
            Our team sees only this message and @{person.username}&apos;s page, never the rest of
            your chat.
          </p>
          <fieldset className="grid gap-1.5 text-sm">
            <legend className="mb-1 font-medium text-ink-200">What&apos;s wrong?</legend>
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
              <label key={r} className="flex items-center gap-2 text-ink-200">
                <input
                  type="radio"
                  name="reason"
                  value={r}
                  required
                  defaultChecked={r === "harassment"}
                  className="accent-(--accent)"
                />
                {REPORT_REASONS[r]}
              </label>
            ))}
          </fieldset>
          <TextareaField
            label="Anything else? (optional)"
            name="details"
            rows={3}
            maxLength={2000}
          />
          <label className="flex items-center gap-2 text-sm text-ink-200">
            <input type="checkbox" name="block" defaultChecked className="accent-(--accent)" />
            Also block @{person.username}
          </label>
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="danger" disabled={pending}>
              {pending ? "Sending…" : "Send report"}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}

// ---------------------------------------------------------------------------------------------

function Composer({
  onSend,
  onTyping,
  placeholder = "Message",
  autoFocus,
}: {
  onSend: (body: string) => Promise<string | null>;
  onTyping?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  async function submit() {
    const body = text.trim();
    if (!body || pending) return;
    setPending(true);
    const err = await onSend(body);
    setPending(false);
    if (err) return setError(err);
    setError(null);
    setText("");
    area.current?.focus();
  }

  const left = MESSAGE_MAX - text.length;
  return (
    <form
      className="grid gap-2 border-t border-white/[0.06] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex items-end gap-2 rounded-[1.4rem] border border-white/10 bg-ink-900/60 p-1.5 pl-4 focus-within:border-(--accent)/60 focus-within:ring-3 focus-within:ring-(--accent)/15">
        <label className="sr-only" htmlFor="chat-composer">
          Message
        </label>
        <textarea
          id="chat-composer"
          ref={area}
          rows={1}
          value={text}
          maxLength={MESSAGE_MAX}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            if (onTyping && Date.now() - lastTyping.current > 3000) {
              lastTyping.current = Date.now();
              onTyping();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.9375rem] leading-relaxed text-ink-100 outline-none placeholder:text-ink-400"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-(--accent) text-ink-950 shadow-[0_6px_20px_-6px_color-mix(in_oklab,var(--accent)_70%,transparent)] transition-[transform,opacity] active:scale-95 disabled:opacity-40"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ArrowUp className="size-4" strokeWidth={2.5} aria-hidden />
          )}
          <span className="sr-only">Send</span>
        </button>
      </div>
      {left < 200 ? (
        <p className="pr-2 text-right font-mono text-xs text-ink-400" aria-live="polite">
          {left} left
        </p>
      ) : null}
    </form>
  );
}

function TypingDots() {
  return (
    <div className="flex items-center gap-2 px-1 py-1" role="status">
      <span className="flex items-center gap-1 rounded-[1.1rem] border border-white/10 bg-white/[0.05] px-3 py-2.5">
        {["#4fd1ff", "#a78bfa", "#d4ff4f"].map((c, i) => (
          <span
            key={c}
            className="size-1.5 animate-bounce rounded-full motion-reduce:animate-none"
            style={{ background: c, animationDelay: `${i * 140}ms` }}
          />
        ))}
      </span>
      <span className="sr-only">Typing…</span>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

export function ThreadView({ initial }: { initial: ThreadData }) {
  const router = useRouter();
  const { live, subscribe } = useChatLive();
  const mounted = useMounted();
  const [t, setT] = useState(initial);
  // A refresh (after an inbox event, say) brings a newer server copy: take its state, keep ours.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setT((c) => ({
      ...withStatus(c, initial.status),
      blockedByMe: initial.blockedByMe,
      canSend: initial.canSend,
      pending: initial.pending,
      incoming: initial.incoming,
      theirRead: Math.max(c.theirRead, initial.theirRead),
      person: initial.person,
    }));
  }
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [reporting, setReporting] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const reportDialog = useRef<HTMLDialogElement>(null);
  const clearDialog = useRef<HTMLDialogElement>(null);
  const blockDialog = useRef<HTMLDialogElement>(null);

  const lastId = t.messages.at(-1)?.id ?? 0;
  const lastTheirs = [...t.messages].reverse().find((m) => !m.mine)?.id ?? 0;
  const lastIdRef = useRef(lastId);
  useEffect(() => {
    lastIdRef.current = lastId;
  }, [lastId]);

  const append = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setT((cur) => {
      const have = new Set(cur.messages.map((m) => m.id));
      const add = incoming.filter((m) => !have.has(m.id));
      if (!add.length) return cur;
      return { ...cur, messages: [...cur.messages, ...add].sort((a, b) => a.id - b.id) };
    });
  }, []);

  const markUnsent = useCallback((ids: number[]) => {
    if (!ids.length) return;
    setT((cur) => ({
      ...cur,
      messages: cur.messages.map((m) =>
        ids.includes(m.id) ? { ...m, body: "", deleted: true } : m,
      ),
    }));
  }, []);

  // Live events for this chat.
  useEffect(
    () =>
      subscribe((e) => {
        if (!("conversationId" in e) || e.conversationId !== t.id) return;
        if (e.type === "message") {
          append([e.message]);
          if (!e.message.mine) {
            setTyping(false);
            // A reply to my request means they accepted it.
            setT((c) => (c.pending ? withStatus(c, "accepted") : c));
          }
        } else if (e.type === "unsend") markUnsent([e.messageId]);
        else if (e.type === "read")
          setT((c) => ({ ...c, theirRead: Math.max(c.theirRead, e.upTo) }));
        else if (e.type === "typing") {
          setTyping(true);
          clearTimeout(typingTimer.current);
          typingTimer.current = setTimeout(() => setTyping(false), 5000);
        }
      }),
    [subscribe, t.id, append, markUnsent],
  );

  // Without a live connection, check for new messages every few seconds while visible.
  useEffect(() => {
    if (live) return;
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      const res = await fetchNewMessages({ conversationId: t.id, after: lastIdRef.current }).catch(
        () => null,
      );
      busy = false;
      if (!res?.ok) return;
      append(res.data.messages);
      markUnsent(res.data.unsent);
      setT((c) => ({
        ...withStatus(c, res.data.status),
        theirRead: Math.max(c.theirRead, res.data.theirRead),
      }));
    };
    const timer = setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, [live, t.id, append, markUnsent]);

  // Mark their messages read while the chat is on screen.
  useEffect(() => {
    if (!lastTheirs || document.visibilityState !== "visible") return;
    void markChatRead({ conversationId: t.id, upTo: lastTheirs });
  }, [lastTheirs, t.id]);

  // Keep the newest message in view unless the person scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [t.messages.length, typing]);

  async function loadOlder() {
    const first = t.messages[0]?.id;
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    const el = scroller.current;
    const before = el ? el.scrollHeight - el.scrollTop : 0;
    const res = await fetchOlderMessages({ conversationId: t.id, before: first });
    setLoadingOlder(false);
    if (!res.ok) return;
    stick.current = false;
    setT((c) => ({
      ...c,
      messages: [...res.data.messages, ...c.messages],
      hasOlder: res.data.hasOlder,
    }));
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - before;
    });
  }

  async function send(body: string) {
    stick.current = true;
    const res = await sendChatMessage({ conversationId: t.id, body });
    if (!res.ok) return res.error;
    append([res.data.message]);
    if (t.incoming) {
      setT((c) => withStatus(c, "accepted"));
      router.refresh();
    } else if (t.pending) setT((c) => ({ ...c, canSend: false }));
    return null;
  }

  async function answer(accept: boolean) {
    const res = await answerChatRequest({ conversationId: t.id, accept });
    if (!res.ok) return;
    if (accept) {
      setT((c) => withStatus(c, "accepted"));
      router.refresh();
    } else router.push("/dashboard/messages");
  }

  async function block(blocked: boolean) {
    const res = await setBlocked({ userId: t.person.id, blocked });
    if (!res.ok) return;
    setT((c) => ({ ...c, blockedByMe: blocked, canSend: !blocked && c.canSend }));
    router.refresh();
  }

  // The last of my messages they've read, for the "Seen" mark.
  const seenId =
    t.status === "accepted"
      ? ([...t.messages].reverse().find((m) => m.mine && m.id <= t.theirRead)?.id ?? 0)
      : 0;
  const lastMine = [...t.messages].reverse().find((m) => m.mine)?.id ?? 0;

  return (
    <Glass className="flex h-full min-h-0 flex-col overflow-hidden">
      <Header
        person={t.person}
        menu={
          <Menu
            label="Chat options"
            items={[
              ...(t.person.slug
                ? [
                    {
                      label: "View page",
                      onSelect: () => window.open(`/${t.person.slug}`, "_blank"),
                    },
                  ]
                : []),
              t.blockedByMe
                ? { label: `Unblock @${t.person.username}`, onSelect: () => void block(false) }
                : {
                    label: `Block @${t.person.username}`,
                    danger: true,
                    onSelect: () => blockDialog.current?.showModal(),
                  },
              {
                label: "Delete chat",
                danger: true,
                onSelect: () => clearDialog.current?.showModal(),
              },
            ]}
          />
        }
      />

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        aria-label={`Chat with ${t.person.displayName}`}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        tabIndex={0}
      >
        {t.hasOlder ? (
          <div className="mb-4 flex justify-center">
            <Button size="sm" variant="ghost" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </Button>
          </div>
        ) : (
          <div className="mb-6 grid justify-items-center gap-2 pt-4 text-center">
            <ChatAvatar person={t.person} size="lg" />
            <p className="font-medium text-ink-100">
              <PersonName person={t.person} size="md" className="justify-center" />
            </p>
            <p className="font-mono text-xs text-ink-400">@{t.person.username} on Refract</p>
          </div>
        )}

        <ol className="grid gap-0.5">
          {t.messages.map((m, i) => {
            const prev = t.messages[i - 1];
            const next = t.messages[i + 1];
            const newDay =
              mounted &&
              (!prev ||
                new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString());
            const joinPrev =
              prev &&
              prev.mine === m.mine &&
              new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_MS &&
              !newDay;
            const joinNext =
              next &&
              next.mine === m.mine &&
              new Date(next.createdAt).getTime() - new Date(m.createdAt).getTime() < GROUP_MS &&
              (!mounted ||
                new Date(next.createdAt).toDateString() === new Date(m.createdAt).toDateString());
            return (
              <li key={m.id} className={cn(!joinPrev && i > 0 && "mt-3")}>
                {newDay ? (
                  <p className="my-4 text-center font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
                    {dayLabel(m.createdAt)}
                  </p>
                ) : null}
                <div
                  className={cn(
                    "group flex items-end gap-1.5",
                    m.mine ? "flex-row-reverse" : "flex-row",
                  )}
                >
                  <div
                    className={cn(
                      "relative max-w-[min(34rem,80%)] px-3.5 py-2 text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap",
                      "rounded-[1.25rem]",
                      m.mine
                        ? cn(
                            "text-ink-950",
                            "bg-[linear-gradient(135deg,color-mix(in_oklab,var(--accent)_92%,white)_0%,var(--accent)_55%,color-mix(in_oklab,var(--accent)_80%,#4fd1ff)_100%)]",
                            "shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_10px_24px_-14px_color-mix(in_oklab,var(--accent)_80%,transparent)]",
                            joinPrev && "rounded-tr-md",
                            joinNext && "rounded-br-md",
                          )
                        : cn(
                            "border border-white/[0.09] bg-white/[0.06] text-ink-100 backdrop-blur-md",
                            "shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]",
                            joinPrev && "rounded-tl-md",
                            joinNext && "rounded-bl-md",
                          ),
                      m.deleted &&
                        "border border-dashed border-white/15 bg-transparent text-ink-400 italic shadow-none [background:none]",
                    )}
                  >
                    {m.deleted ? (
                      m.mine ? (
                        "You unsent a message"
                      ) : (
                        "Message unsent"
                      )
                    ) : (
                      <MessageText text={m.body} />
                    )}
                    <span className="sr-only">
                      {m.mine ? " — sent by you" : ` — from ${t.person.displayName}`}
                      {mounted ? ` at ${clock(m.createdAt)}` : ""}
                    </span>
                  </div>
                  {!m.deleted ? (
                    <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                      <Menu
                        label="Message options"
                        align={m.mine ? "end" : "start"}
                        buttonClass="size-7 rounded-lg"
                        items={[
                          {
                            label: copied === m.id ? "Copied" : "Copy text",
                            icon:
                              copied === m.id ? (
                                <Check className="size-3.5" aria-hidden />
                              ) : (
                                <Copy className="size-3.5" aria-hidden />
                              ),
                            onSelect: async () => {
                              await navigator.clipboard.writeText(m.body);
                              setCopied(m.id);
                              setTimeout(() => setCopied(null), 1500);
                            },
                          },
                          m.mine
                            ? {
                                label: "Unsend",
                                icon: <Undo2 className="size-3.5" aria-hidden />,
                                danger: true,
                                onSelect: async () => {
                                  const res = await unsendChatMessage({ messageId: m.id });
                                  if (res.ok) markUnsent([m.id]);
                                },
                              }
                            : {
                                label: "Report",
                                icon: <Flag className="size-3.5" aria-hidden />,
                                danger: true,
                                onSelect: () => {
                                  setReporting(m.id);
                                  reportDialog.current?.showModal();
                                },
                              },
                        ]}
                      />
                    </div>
                  ) : null}
                </div>
                {!joinNext && mounted ? (
                  <p
                    className={cn(
                      "mt-1 px-1 font-mono text-[0.625rem] text-ink-500",
                      m.mine ? "text-right" : "text-left",
                    )}
                    aria-hidden
                  >
                    {clock(m.createdAt)}
                    {m.mine && m.id === seenId && m.id === lastMine ? (
                      <span className="text-ink-300"> · Seen</span>
                    ) : null}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {seenId > 0 && seenId === lastMine ? <p className="sr-only">Seen</p> : null}
        {typing ? <TypingDots /> : null}
      </div>

      {t.incoming && !t.blockedByMe ? (
        <div className="grid gap-3 border-t border-white/[0.06] p-4">
          <p className="text-sm text-ink-300">
            <span className="text-ink-100">{t.person.displayName}</span> wants to message you. They
            won&apos;t know you&apos;ve read it unless you accept or reply.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => answer(true)}>
              Accept
            </Button>
            <Button size="sm" variant="glass" onClick={() => answer(false)}>
              Delete request
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:text-danger"
              onClick={() => blockDialog.current?.showModal()}
            >
              Block
            </Button>
          </div>
        </div>
      ) : t.blockedByMe ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] p-4 text-sm text-ink-300">
          You blocked @{t.person.username}. Neither of you can send messages.
          <Button size="sm" variant="glass" onClick={() => block(false)}>
            Unblock
          </Button>
        </div>
      ) : !t.canSend ? (
        <p className="border-t border-white/[0.06] p-4 text-sm text-ink-400">
          {t.pending
            ? `Request sent. You can send more once @${t.person.username} accepts.`
            : "You can't reply to this chat."}
        </p>
      ) : (
        <Composer
          onSend={send}
          onTyping={
            live && t.status === "accepted"
              ? () => void sendTyping({ conversationId: t.id })
              : undefined
          }
        />
      )}

      <ReportDialog
        dialog={reportDialog}
        messageId={reporting}
        person={t.person}
        onDone={(blocked) => {
          if (blocked) setT((c) => ({ ...c, blockedByMe: true, canSend: false }));
          router.refresh();
        }}
      />
      <ConfirmDialog
        dialog={clearDialog}
        title="Delete this chat?"
        description={`The messages disappear for you. ${t.person.displayName} keeps their copy.`}
        confirm="Delete chat"
        danger
        onConfirm={async () => {
          const res = await clearChat({ conversationId: t.id });
          if (res.ok) {
            router.push("/dashboard/messages");
            router.refresh();
          }
        }}
      />
      <ConfirmDialog
        dialog={blockDialog}
        title={`Block @${t.person.username}?`}
        description="They can't message you, and you can't message them. They aren't told. You can unblock them in Settings."
        confirm="Block"
        danger
        onConfirm={() => block(true)}
      />
    </Glass>
  );
}

/** Once a request is accepted, the person who sent it can write freely. */
function withStatus(c: ThreadData, status: ThreadData["status"]): ThreadData {
  if (status !== "accepted" || c.status === "accepted") return { ...c, status };
  return { ...c, status, pending: false, incoming: false, canSend: !c.blockedByMe };
}

/** First message to someone: starts a request they can accept, delete or block. */
export function ComposeView({ person }: { person: Person }) {
  const router = useRouter();
  return (
    <Glass className="flex h-full min-h-0 flex-col overflow-hidden">
      <Header person={person} />
      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6 text-center">
        <div className="grid max-w-sm justify-items-center gap-3">
          <ChatAvatar person={person} size="lg" />
          <p className="font-display text-2xl tracking-tight">Say hi to {person.displayName}</p>
          <p className="text-sm text-ink-400">
            Your first message arrives as a request. You can send more once @{person.username}{" "}
            accepts.
          </p>
        </div>
      </div>
      <Composer
        autoFocus
        placeholder={`Message @${person.username}`}
        onSend={async (body) => {
          const res = await sendChatMessage({ toUserId: person.id, body });
          if (!res.ok) return res.error;
          router.push(`/dashboard/messages/${res.data.conversationId}`);
          router.refresh();
          return null;
        }}
      />
    </Glass>
  );
}
