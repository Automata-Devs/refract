import "server-only";
import { nameBadge } from "@/lib/badges";
import { roleBadges } from "@/lib/roles";
import { readBadges, readExtras, type Badge } from "@/lib/validation/details";
import { bannedNow } from "./bans";
import { and, asc, count, desc, eq, gt, gte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLog,
  chatSettings,
  conversation,
  message,
  profile,
  report,
  user,
  userBlock,
} from "@/db/schema";
import type { ChatEvent, ChatMessage, ChatSettings } from "@/lib/validation/chat";
import type { ReportReason } from "@/lib/validation/report";
import type { Hit } from "@/lib/automod/text";
import * as automod from "./automod";
import { mutedUntil } from "./enforcement";
import { audit, recentActions } from "./audit";
import { publish } from "./realtime";

/** New chat requests a person can send per day, and messages per minute. */
export const REQUESTS_PER_DAY = 20;
export const MESSAGES_PER_MINUTE = 30;
/** The same text in this many chats within 10 minutes is mass messaging. */
export const SPAM_COPIES = 4;
export const PAGE = 50;
/** Reports of chat messages one person can send per day. */
export const REPORTS_PER_DAY = 10;
const REPORT_ACTION = "chat.report";

export class ChatError extends Error {}

type Convo = typeof conversation.$inferSelect;

const pair = (a: string, b: string) => (a < b ? ([a, b] as const) : ([b, a] as const));
const side = (c: Convo, me: string) => (c.userA === me ? "A" : "B");
const otherOf = (c: Convo, me: string) => (c.userA === me ? c.userB : c.userA);
const readOf = (c: Convo, who: "A" | "B") => (who === "A" ? c.readA : c.readB);
const clearedOf = (c: Convo, who: "A" | "B") => (who === "A" ? c.clearedA : c.clearedB);

// ---------------------------------------------------------------------------------------------
// Settings and blocks

const DEFAULT_SETTINGS: ChatSettings = { allow: "everyone", showButton: true };

export async function getChatSettings(userId: string): Promise<ChatSettings> {
  const [row] = await db()
    .select({ allow: chatSettings.allow, showButton: chatSettings.showButton })
    .from(chatSettings)
    .where(eq(chatSettings.userId, userId));
  return row ?? DEFAULT_SETTINGS;
}

export async function saveChatSettings(userId: string, s: ChatSettings) {
  await db()
    .insert(chatSettings)
    .values({ userId, ...s })
    .onConflictDoUpdate({ target: chatSettings.userId, set: { ...s, updatedAt: new Date() } });
}

/** True when either person has blocked the other. */
export async function blockedEitherWay(a: string, b: string): Promise<boolean> {
  const [row] = await db()
    .select({ n: count() })
    .from(userBlock)
    .where(
      or(
        and(eq(userBlock.blockerId, a), eq(userBlock.blockedId, b)),
        and(eq(userBlock.blockerId, b), eq(userBlock.blockedId, a)),
      ),
    );
  return (row?.n ?? 0) > 0;
}

export async function blockUser(me: string, other: string) {
  if (me === other) throw new ChatError("You can't block yourself.");
  await db().insert(userBlock).values({ blockerId: me, blockedId: other }).onConflictDoNothing();
  await publish(me, { type: "inbox" });
}

export async function unblockUser(me: string, other: string) {
  await db()
    .delete(userBlock)
    .where(and(eq(userBlock.blockerId, me), eq(userBlock.blockedId, other)));
  await publish(me, { type: "inbox" });
}

export async function listBlocked(me: string) {
  return db()
    .select({ id: user.id, username: user.username, blockedAt: userBlock.createdAt })
    .from(userBlock)
    .innerJoin(user, eq(user.id, userBlock.blockedId))
    .where(eq(userBlock.blockerId, me))
    .orderBy(desc(userBlock.createdAt));
}

// ---------------------------------------------------------------------------------------------
// People

export type ChatPerson = {
  id: string;
  username: string;
  displayName: string;
  avatarKey: string | null;
  /** Their public page, if it's live. */
  slug: string | null;
  /** Their highest badge that shows next to names (lib/badges.ts NAME_BADGES), if any. */
  badge: Badge | null;
};

/** Name and avatar come from the person's first page; accounts without a page use the username. */
async function people(ids: string[]): Promise<Map<string, ChatPerson>> {
  if (!ids.length) return new Map();
  const rows = await db().execute<{
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_key: string | null;
    slug: string | null;
    role: string | null;
    badges: string[] | null;
    details: unknown;
  }>(sql`
    select u.id, u.username, u.role, p.display_name, p.avatar_key, p.badges, p.details,
      case when p.published and p.suspended_at is null and (not coalesce(u.banned, false) or (u.ban_expires is not null and u.ban_expires < now()))
        then p.slug end as slug
    from "user" u
    left join lateral (
      select * from profile where user_id = u.id order by created_at limit 1
    ) p on true
    where u.id in (${sql.join(
      ids.map((i) => sql`${i}`),
      sql`, `,
    )})
  `);
  return new Map(
    rows.rows.map((r) => [
      r.id,
      {
        id: r.id,
        username: r.username ?? "unknown",
        displayName: r.display_name || r.username || "Refract user",
        avatarKey: r.avatar_key,
        slug: r.slug,
        badge: nameBadge({
          team: roleBadges(r.role),
          granted: readBadges(r.badges ?? []),
          hidden: readExtras(r.details ?? {}).hiddenBadges,
        }),
      },
    ]),
  );
}

/** Who you'd be writing to from /dashboard/messages/new/[username], or why you can't. */
export async function findRecipient(
  me: string,
  username: string,
): Promise<
  | { ok: true; person: ChatPerson; conversationId: string | null }
  | { ok: false; reason: "missing" | "self" | "closed" | "blocked" }
> {
  const [u] = await db()
    .select({ id: user.id, banned: user.banned, banExpires: user.banExpires })
    .from(user)
    .where(sql`lower(${user.username}) = ${username.toLowerCase()}`)
    .limit(1);
  if (!u || bannedNow(u)) return { ok: false, reason: "missing" };
  if (u.id === me) return { ok: false, reason: "self" };
  if (await blockedEitherWay(me, u.id)) return { ok: false, reason: "blocked" };
  const [a, b] = pair(me, u.id);
  const [existing] = await db()
    .select({ id: conversation.id })
    .from(conversation)
    .where(and(eq(conversation.userA, a), eq(conversation.userB, b)));
  if (!existing && (await getChatSettings(u.id)).allow === "nobody")
    return { ok: false, reason: "closed" };
  const person = (await people([u.id])).get(u.id)!;
  return { ok: true, person, conversationId: existing?.id ?? null };
}

// ---------------------------------------------------------------------------------------------
// Sending

async function loadConversation(me: string, id: string): Promise<Convo> {
  const [c] = await db().select().from(conversation).where(eq(conversation.id, id));
  if (!c || (c.userA !== me && c.userB !== me)) throw new ChatError("That chat doesn't exist.");
  return c;
}

const toMessage = (
  row: { id: number; senderId: string; body: string; deletedAt: Date | null; createdAt: Date },
  viewer: string,
): ChatMessage => ({
  id: row.id,
  mine: row.senderId === viewer,
  body: row.deletedAt ? "" : row.body,
  deleted: !!row.deletedAt,
  createdAt: row.createdAt.toISOString(),
});

/**
 * Sends a message, to an existing chat (`conversationId`) or to a person (`toUserId`), starting a
 * request if they've never talked. A request carries one message until it's accepted; replying
 * to a request accepts it.
 */
export async function sendMessage(
  me: string,
  input: { conversationId?: string; toUserId?: string; body: string },
): Promise<{ conversationId: string; message: ChatMessage }> {
  const [muted, [{ n: lastMinute }]] = await Promise.all([
    mutedUntil(me),
    db()
      .select({ n: count() })
      .from(message)
      .where(
        and(eq(message.senderId, me), gte(message.createdAt, sql`now() - interval '1 minute'`)),
      ),
  ]);
  if (muted)
    throw new ChatError(
      `You can't send messages until ${muted.toUTCString().replace(" GMT", " UTC")}. See Account status for why.`,
    );
  if (lastMinute >= MESSAGES_PER_MINUTE)
    throw new ChatError("You're sending messages very fast. Wait a moment and try again.");

  // Auto-mod: clear rule breaks never reach the other person.
  const [sender] = await db().select({ role: user.role }).from(user).where(eq(user.id, me));
  const screened = await automod.check({ message: input.body }, { role: sender?.role });
  if (screened.block) {
    await automod.recordBlock(me, screened.block, "message");
    throw new ChatError(screened.block.message);
  }

  let c: Convo | undefined;
  if (input.conversationId) {
    c = await loadConversation(me, input.conversationId);
  } else if (input.toUserId) {
    const other = input.toUserId;
    if (other === me) throw new ChatError("You can't message yourself.");
    const [a, b] = pair(me, other);
    [c] = await db()
      .select()
      .from(conversation)
      .where(and(eq(conversation.userA, a), eq(conversation.userB, b)));
    if (!c) {
      const [target] = await db()
        .select({ banned: user.banned, banExpires: user.banExpires })
        .from(user)
        .where(eq(user.id, other));
      if (!target || bannedNow(target)) throw new ChatError("That account doesn't exist.");
      if ((await getChatSettings(other)).allow === "nobody")
        throw new ChatError("This person isn't accepting messages.");
      const [{ n: today }] = await db()
        .select({ n: count() })
        .from(conversation)
        .where(
          and(
            eq(conversation.requestedBy, me),
            gte(conversation.createdAt, sql`now() - interval '1 day'`),
          ),
        );
      if (today >= REQUESTS_PER_DAY)
        throw new ChatError("You've started a lot of new chats today. Try again tomorrow.");
      [c] = await db()
        .insert(conversation)
        .values({ userA: a, userB: b, requestedBy: me, status: "request" })
        .onConflictDoNothing()
        .returning();
      // Someone else's request won the race: use theirs.
      c ??= (
        await db()
          .select()
          .from(conversation)
          .where(and(eq(conversation.userA, a), eq(conversation.userB, b)))
      )[0];
    }
  }
  if (!c) throw new ChatError("That chat doesn't exist.");
  const other = otherOf(c, me);
  if (await blockedEitherWay(me, other)) throw new ChatError("You can't message this person.");
  const [them] = await db()
    .select({ banned: user.banned, banExpires: user.banExpires })
    .from(user)
    .where(eq(user.id, other));
  if (!them || bannedNow(them)) throw new ChatError("That account doesn't exist.");

  if (c.status !== "accepted") {
    if (c.requestedBy === me) {
      const [{ n: sent }] = await db()
        .select({ n: count() })
        .from(message)
        .where(eq(message.conversationId, c.id));
      if (sent > 0)
        throw new ChatError("Your request is waiting. You can send more once they accept it.");
    } else {
      // Replying to a request accepts it.
      await db().update(conversation).set({ status: "accepted" }).where(eq(conversation.id, c.id));
    }
  }

  // The same message pasted into many chats at once is spam.
  const norm = input.body.trim().toLowerCase().replace(/\s+/g, " ");
  if (norm.length >= 8) {
    const [{ n: copies }] = await db()
      .select({ n: sql<number>`count(distinct ${message.conversationId})::int` })
      .from(message)
      .where(
        and(
          eq(message.senderId, me),
          ne(message.conversationId, c.id),
          gte(message.createdAt, sql`now() - interval '10 minutes'`),
          sql`lower(regexp_replace(trim(${message.body}), '\\s+', ' ', 'g')) = ${norm}`,
        ),
      );
    if (copies >= SPAM_COPIES - 1) {
      const hit: Hit = {
        id: "chat.mass_message",
        rule: "spam",
        severity: "block",
        message:
          "You've sent this same message to a lot of people. Slow down: mass messaging isn't allowed.",
        match: norm.slice(0, 200),
      };
      await automod.recordBlock(me, hit, "message");
      await automod.recordFlags({ userId: me }, [
        {
          ...hit,
          severity: "flag",
          message: `Sent the same message to ${copies + 1}+ chats in 10 minutes.`,
        },
      ]);
      throw new ChatError(hit.message);
    }
  }

  const [row] = await db()
    .insert(message)
    .values({ conversationId: c.id, senderId: me, body: input.body })
    .returning();
  if (screened.flags.length)
    await automod.recordFlags({ userId: me, messageId: row.id }, screened.flags);
  automod.later(() => automod.aiText({ userId: me, messageId: row.id }, input.body));
  const mine = side(c, me);
  await db()
    .update(conversation)
    .set({
      lastMessageAt: row.createdAt,
      ...(mine === "A" ? { readA: row.id } : { readB: row.id }),
    })
    .where(eq(conversation.id, c.id));

  await Promise.all([
    publish(other, { type: "message", conversationId: c.id, message: toMessage(row, other) }),
    publish(me, { type: "message", conversationId: c.id, message: toMessage(row, me) }),
  ]);
  return { conversationId: c.id, message: toMessage(row, me) };
}

export async function unsendMessage(me: string, messageId: number) {
  const [row] = await db()
    .update(message)
    .set({ body: "", deletedAt: new Date() })
    .where(and(eq(message.id, messageId), eq(message.senderId, me)))
    .returning({ conversationId: message.conversationId });
  if (!row) throw new ChatError("You can only unsend your own messages.");
  const c = await loadConversation(me, row.conversationId);
  const event: ChatEvent = { type: "unsend", conversationId: c.id, messageId };
  await Promise.all([publish(otherOf(c, me), event), publish(me, event)]);
}

// ---------------------------------------------------------------------------------------------
// Reading

export type InboxEntry = {
  id: string;
  person: ChatPerson;
  status: "request" | "accepted" | "declined";
  /** You sent the request and they haven't answered. */
  pending: boolean;
  last: { body: string; mine: boolean; deleted: boolean; createdAt: string } | null;
  unread: number;
};

/**
 * Your chats, newest first. "requests" are other people's requests waiting for you; "chats" is
 * everything else you can see, including requests you've sent. People you've blocked are left out.
 */
export async function listInbox(me: string, box: "chats" | "requests"): Promise<InboxEntry[]> {
  const rows = await db().execute<{
    id: string;
    other: string;
    status: "request" | "accepted" | "declined";
    requested_by: string | null;
    last_id: number | null;
    last_body: string | null;
    last_sender: string | null;
    last_deleted: boolean | null;
    last_at: string | null;
    unread: number;
  }>(sql`
    with mine as (
      select c.*,
        case when c.user_a = ${me} then c.user_b else c.user_a end as other,
        case when c.user_a = ${me} then c.read_a else c.read_b end as my_read,
        case when c.user_a = ${me} then c.cleared_a else c.cleared_b end as my_cleared
      from conversation c
      where (c.user_a = ${me} or c.user_b = ${me})
    )
    select m.id, m.other, m.status, m.requested_by,
      l.id as last_id, l.body as last_body, l.sender_id as last_sender,
      l.deleted_at is not null as last_deleted, l.created_at as last_at,
      (select count(*)::int from message x
        where x.conversation_id = m.id and x.sender_id <> ${me}
          and x.id > greatest(m.my_read, m.my_cleared)) as unread
    from mine m
    left join lateral (
      select * from message where conversation_id = m.id and id > m.my_cleared
      order by id desc limit 1
    ) l on true
    where l.id is not null
      and not exists (select 1 from user_block b where b.blocker_id = ${me} and b.blocked_id = m.other)
      and ${
        box === "requests"
          ? sql`m.status = 'request' and m.requested_by <> ${me}`
          : sql`(m.status = 'accepted' or m.requested_by = ${me})`
      }
    order by l.id desc
    limit 100
  `);
  const who = await people(rows.rows.map((r) => r.other));
  return rows.rows.map((r) => ({
    id: r.id,
    person: who.get(r.other)!,
    status: r.status,
    pending: r.status !== "accepted" && r.requested_by === me,
    last: r.last_id
      ? {
          body: r.last_deleted ? "" : (r.last_body ?? ""),
          mine: r.last_sender === me,
          deleted: !!r.last_deleted,
          createdAt: new Date(r.last_at!).toISOString(),
        }
      : null,
    unread: Number(r.unread),
  }));
}

/** For the sidebar badge: chats with unread messages, plus requests waiting for you. */
export async function unreadSummary(me: string): Promise<{ chats: number; requests: number }> {
  const [chats, requests] = await Promise.all([listInbox(me, "chats"), listInbox(me, "requests")]);
  return {
    chats: chats.filter((c) => c.unread > 0 && c.status === "accepted").length,
    requests: requests.length,
  };
}

export type Thread = {
  id: string;
  person: ChatPerson;
  status: "request" | "accepted" | "declined";
  /** You sent the request and they haven't answered. */
  pending: boolean;
  /** Someone else's request: you can accept, delete or block. */
  incoming: boolean;
  /** You've blocked them. If they blocked you, you just can't send. */
  blockedByMe: boolean;
  canSend: boolean;
  /** Up to which of your messages they've read. */
  theirRead: number;
  messages: ChatMessage[];
  hasOlder: boolean;
};

export async function getThread(
  me: string,
  id: string,
  opts: { before?: number } = {},
): Promise<Thread> {
  const c = await loadConversation(me, id);
  const who = side(c, me);
  const other = otherOf(c, me);
  const rows = await db()
    .select()
    .from(message)
    .where(
      and(
        eq(message.conversationId, id),
        gt(message.id, clearedOf(c, who)),
        opts.before ? sql`${message.id} < ${opts.before}` : undefined,
      ),
    )
    .orderBy(desc(message.id))
    .limit(PAGE + 1);
  const hasOlder = rows.length > PAGE;
  const [blocks, person, [them]] = await Promise.all([
    db()
      .select({ blocker: userBlock.blockerId })
      .from(userBlock)
      .where(
        or(
          and(eq(userBlock.blockerId, me), eq(userBlock.blockedId, other)),
          and(eq(userBlock.blockerId, other), eq(userBlock.blockedId, me)),
        ),
      ),
    people([other]),
    db()
      .select({ banned: user.banned, banExpires: user.banExpires })
      .from(user)
      .where(eq(user.id, other)),
  ]);
  const blockedByMe = blocks.some((b) => b.blocker === me);
  const pending = c.status !== "accepted" && c.requestedBy === me;
  const sentAny = rows.some((r) => r.senderId === me);
  return {
    id,
    person: person.get(other)!,
    status: c.status,
    pending,
    incoming: c.status !== "accepted" && c.requestedBy !== me,
    blockedByMe,
    canSend: blocks.length === 0 && !(them && bannedNow(them)) && !(pending && sentAny),
    theirRead: readOf(c, who === "A" ? "B" : "A"),
    messages: rows
      .slice(0, PAGE)
      .reverse()
      .map((r) => toMessage(r, me)),
    hasOlder,
  };
}

/** New messages since `after`, for the every-few-seconds check when there's no live connection. */
export async function messagesSince(me: string, id: string, after: number) {
  const c = await loadConversation(me, id);
  const who = side(c, me);
  const rows = await db()
    .select()
    .from(message)
    .where(and(eq(message.conversationId, id), gt(message.id, Math.max(after, clearedOf(c, who)))))
    .orderBy(asc(message.id))
    .limit(200);
  // Unsent messages keep their id; send back recent unsends so an open thread can blank them.
  const unsent = await db()
    .select({ id: message.id })
    .from(message)
    .where(
      and(eq(message.conversationId, id), sql`${message.deletedAt} > now() - interval '1 minute'`),
    );
  return {
    messages: rows.map((r) => toMessage(r, me)),
    unsent: unsent.map((u) => u.id),
    theirRead: readOf(c, who === "A" ? "B" : "A"),
    status: c.status,
  };
}

export async function markRead(me: string, id: string, upTo: number) {
  const c = await loadConversation(me, id);
  const who = side(c, me);
  if (upTo <= readOf(c, who)) return;
  await db()
    .update(conversation)
    .set(
      who === "A"
        ? { readA: sql`greatest(${conversation.readA}, ${upTo})` }
        : { readB: sql`greatest(${conversation.readB}, ${upTo})` },
    )
    .where(eq(conversation.id, id));
  // Only an accepted chat tells the sender it was seen: reading a request isn't answering it.
  if (c.status === "accepted")
    await publish(otherOf(c, me), { type: "read", conversationId: id, upTo });
  await publish(me, { type: "inbox" });
}

export async function typing(me: string, id: string) {
  const c = await loadConversation(me, id);
  if (c.status !== "accepted") return;
  await publish(otherOf(c, me), { type: "typing", conversationId: id });
}

// ---------------------------------------------------------------------------------------------
// Requests, clearing and reports

export async function answerRequest(me: string, id: string, accept: boolean) {
  const c = await loadConversation(me, id);
  if (c.requestedBy === me || c.status === "accepted")
    throw new ChatError("There's no request to answer.");
  await db()
    .update(conversation)
    .set({ status: accept ? "accepted" : "declined" })
    .where(eq(conversation.id, id));
  // A declined request just stays "waiting" for the sender: no signal to push against.
  if (accept) await publish(otherOf(c, me), { type: "inbox" });
  await publish(me, { type: "inbox" });
}

/** Hides everything so far from your side only. The other person keeps their copy. */
export async function clearConversation(me: string, id: string) {
  const c = await loadConversation(me, id);
  const [last] = await db()
    .select({ id: message.id })
    .from(message)
    .where(eq(message.conversationId, id))
    .orderBy(desc(message.id))
    .limit(1);
  const upTo = last?.id ?? 0;
  const who = side(c, me);
  await db()
    .update(conversation)
    .set(who === "A" ? { clearedA: upTo, readA: upTo } : { clearedB: upTo, readB: upTo })
    .where(eq(conversation.id, id));
  // Once both sides have cleared everything, nobody can see the messages: delete them.
  const otherCleared = clearedOf(c, who === "A" ? "B" : "A");
  if (otherCleared >= upTo) await db().delete(conversation).where(eq(conversation.id, id));
  await publish(me, { type: "inbox" });
}

/**
 * Reports a message you received. Staff see only this message (copied as evidence) and the
 * sender's page; never the rest of the chat.
 */
export async function reportMessage(
  me: string,
  input: { messageId: number; reason: ReportReason; details: string; block: boolean },
): Promise<string> {
  const [m] = await db()
    .select({
      id: message.id,
      body: message.body,
      senderId: message.senderId,
      conversationId: message.conversationId,
      deletedAt: message.deletedAt,
      createdAt: message.createdAt,
    })
    .from(message)
    .where(eq(message.id, input.messageId));
  if (!m || m.senderId === me) throw new ChatError("You can only report messages sent to you.");
  await loadConversation(me, m.conversationId);
  // Once per message, and a daily cap: every report means staff time and an AI check.
  const [before] = await db()
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, me),
        eq(auditLog.action, REPORT_ACTION),
        eq(auditLog.targetId, String(m.id)),
      ),
    )
    .limit(1);
  if (before) throw new ChatError("You've already reported this message.");
  if ((await recentActions(me, REPORT_ACTION, 86_400_000)) >= REPORTS_PER_DAY)
    throw new ChatError("You've sent several reports today. Please try again tomorrow.");
  const [[sender], [page]] = await Promise.all([
    db().select({ username: user.username }).from(user).where(eq(user.id, m.senderId)),
    db()
      .select({ id: profile.id })
      .from(profile)
      .where(eq(profile.userId, m.senderId))
      .orderBy(asc(profile.createdAt))
      .limit(1),
  ]);
  const [row] = await db()
    .insert(report)
    .values({
      profileId: page?.id ?? null,
      messageId: m.id,
      reason: input.reason,
      details: input.details || "Reported from a chat.",
      evidence: `@${sender?.username ?? "unknown"} at ${m.createdAt.toISOString()}:\n${
        m.deletedAt ? "(unsent before the report)" : m.body
      }`,
    })
    .returning({ id: report.id });
  await audit(me, REPORT_ACTION, { type: "message", id: String(m.id) });
  if (input.block) await blockUser(me, m.senderId);
  return row.id;
}
