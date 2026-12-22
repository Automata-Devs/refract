import type { CachedMessage, CaseKind, ModCase } from "../../src/lib/discord-bot/format";

/**
 * The bot's data, in the Durable Object's own SQLite database: moderation cases, XP, tickets,
 * reminders, giveaways, and a short-lived copy of recent messages so deleted and edited messages
 * can be logged. Nothing here goes to the site's Postgres.
 */

/** How long message copies are kept for the logs. */
export const MESSAGE_TTL_MS = 7 * 86_400_000;

/** How long a checked profile name or picture is remembered. */
export const SEEN_TTL_MS = 90 * 86_400_000;

/** How long and how many console lines are kept. */
export const CONSOLE_TTL_MS = 14 * 86_400_000;
export const CONSOLE_KEEP = 5000;

export type ConsoleLevel = "info" | "warn" | "error";
export type ConsoleLine = {
  id: number;
  at: number;
  level: ConsoleLevel;
  source: string;
  message: string;
};

type Row = Record<string, SqlStorageValue>;

export class Store {
  constructor(private sql: SqlStorage) {
    sql.exec(`
      CREATE TABLE IF NOT EXISTS cases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL, user_id TEXT NOT NULL, user_tag TEXT NOT NULL,
        mod_id TEXT NOT NULL, mod_tag TEXT NOT NULL, reason TEXT,
        duration_ms INTEGER, created INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS cases_user ON cases (user_id);
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, author_id TEXT NOT NULL,
        author_tag TEXT NOT NULL, content TEXT NOT NULL, attachments TEXT NOT NULL,
        created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS messages_created ON messages (created);
      CREATE TABLE IF NOT EXISTS levels (
        user_id TEXT PRIMARY KEY, tag TEXT NOT NULL, xp INTEGER NOT NULL, last INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS levels_xp ON levels (xp DESC);
      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, channel_id TEXT NOT NULL,
        text TEXT NOT NULL, due INTEGER NOT NULL, created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS reminders_due ON reminders (due);
      CREATE TABLE IF NOT EXISTS giveaways (
        message_id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, prize TEXT NOT NULL,
        winners INTEGER NOT NULL, ends INTEGER NOT NULL, host_id TEXT NOT NULL,
        ended INTEGER NOT NULL DEFAULT 0, winner_ids TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE IF NOT EXISTS entries (
        message_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (message_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS console (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, level TEXT NOT NULL,
        source TEXT NOT NULL, message TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ai_seen (key TEXT PRIMARY KEY, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tickets (
        channel_id TEXT PRIMARY KEY, number INTEGER NOT NULL, user_id TEXT NOT NULL,
        subject TEXT NOT NULL, created INTEGER NOT NULL, closed INTEGER
      );
      CREATE TABLE IF NOT EXISTS ticket_claims (channel_id TEXT PRIMARY KEY, user_id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS case_posts (
        case_id INTEGER PRIMARY KEY, channel_id TEXT NOT NULL, message_id TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS temp_bans (
        user_id TEXT PRIMARY KEY, tag TEXT NOT NULL, until INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS locks (channel_id TEXT PRIMARY KEY, deny TEXT NOT NULL);
    `);
  }

  private all(query: string, ...args: SqlStorageValue[]): Row[] {
    return this.sql.exec(query, ...args).toArray() as Row[];
  }
  private first(query: string, ...args: SqlStorageValue[]): Row | null {
    return this.all(query, ...args)[0] ?? null;
  }

  // Cases

  addCase(c: Omit<ModCase, "id">): ModCase {
    const row = this.first(
      `INSERT INTO cases (kind, user_id, user_tag, mod_id, mod_tag, reason, duration_ms, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      c.kind,
      c.userId,
      c.userTag,
      c.modId,
      c.modTag,
      c.reason,
      c.durationMs,
      c.created,
    );
    return { ...c, id: Number(row?.id), active: true };
  }

  private toCase = (r: Row): ModCase => ({
    id: Number(r.id),
    kind: r.kind as CaseKind,
    userId: String(r.user_id),
    userTag: String(r.user_tag),
    modId: String(r.mod_id),
    modTag: String(r.mod_tag),
    reason: (r.reason as string | null) ?? null,
    durationMs: r.duration_ms === null ? null : Number(r.duration_ms),
    created: Number(r.created),
    active: Number(r.active) === 1,
  });

  casesFor(userId: string, limit = 15) {
    return this.all(
      "SELECT * FROM cases WHERE user_id = ? ORDER BY id DESC LIMIT ?",
      userId,
      limit,
    ).map(this.toCase);
  }

  /** Warnings that still count: not removed, and given after `since`. */
  activeWarnings(userId: string, since = 0) {
    return Number(
      this.first(
        "SELECT count(*) AS n FROM cases WHERE user_id = ? AND kind = 'warn' AND active = 1 AND created > ?",
        userId,
        since,
      )?.n ?? 0,
    );
  }

  case(id: number) {
    const r = this.first("SELECT * FROM cases WHERE id = ?", id);
    return r ? this.toCase(r) : null;
  }

  setReason(id: number, reason: string) {
    const r = this.first("UPDATE cases SET reason = ? WHERE id = ? RETURNING *", reason, id);
    return r ? this.toCase(r) : null;
  }

  /** Where a case was posted in the mod log, so it can be corrected there. */
  setCasePost(id: number, channelId: string, messageId: string) {
    this.sql.exec(
      "INSERT OR REPLACE INTO case_posts (case_id, channel_id, message_id) VALUES (?, ?, ?)",
      id,
      channelId,
      messageId,
    );
  }

  casePost(id: number) {
    const r = this.first("SELECT * FROM case_posts WHERE case_id = ?", id);
    return r ? { channelId: String(r.channel_id), messageId: String(r.message_id) } : null;
  }

  /** Members whose latest ban or unban was a ban, newest first, for /unban's suggestions. */
  banned(search: string, limit = 25) {
    return this.all(
      `SELECT user_id, user_tag FROM cases WHERE id IN (
         SELECT max(id) FROM cases WHERE kind IN ('ban', 'unban') GROUP BY user_id
       ) AND kind = 'ban' AND (instr(lower(user_tag), lower(?)) > 0 OR instr(user_id, ?) = 1)
       ORDER BY id DESC LIMIT ?`,
      search,
      search,
      limit,
    ).map((r) => ({ userId: String(r.user_id), tag: String(r.user_tag) }));
  }

  // Bans that end by themselves

  setTempBan(userId: string, tag: string, until: number) {
    this.sql.exec(
      "INSERT OR REPLACE INTO temp_bans (user_id, tag, until) VALUES (?, ?, ?)",
      userId,
      tag,
      until,
    );
  }

  clearTempBan(userId: string) {
    this.sql.exec("DELETE FROM temp_bans WHERE user_id = ?", userId);
  }

  dueTempBans(now: number) {
    return this.all("SELECT * FROM temp_bans WHERE until <= ? LIMIT 10", now).map((r) => ({
      userId: String(r.user_id),
      tag: String(r.tag),
    }));
  }

  // Locked channels: what @everyone was already denied, so unlocking gives back no more than that.

  /** Remembers it unless the channel is locked already. */
  saveLock(channelId: string, deny: string) {
    this.sql.exec("INSERT OR IGNORE INTO locks (channel_id, deny) VALUES (?, ?)", channelId, deny);
  }

  takeLock(channelId: string) {
    const r = this.first("DELETE FROM locks WHERE channel_id = ? RETURNING deny", channelId);
    return r ? String(r.deny) : null;
  }

  /** Removes one warning. Returns it, or null when there's no such active warning. */
  removeWarning(id: number) {
    const row = this.first(
      "UPDATE cases SET active = 0 WHERE id = ? AND kind = 'warn' AND active = 1 RETURNING *",
      id,
    );
    return row ? this.toCase(row) : null;
  }

  clearWarnings(userId: string) {
    return this.all(
      "UPDATE cases SET active = 0 WHERE user_id = ? AND kind = 'warn' AND active = 1 RETURNING id",
      userId,
    ).length;
  }

  caseCount() {
    return Number(this.first("SELECT count(*) AS n FROM cases")?.n ?? 0);
  }

  recentCases(limit = 25) {
    return this.all("SELECT * FROM cases ORDER BY id DESC LIMIT ?", limit).map(this.toCase);
  }

  // Message copies

  saveMessage(m: CachedMessage) {
    this.sql.exec(
      `INSERT OR REPLACE INTO messages (id, channel_id, author_id, author_tag, content, attachments, created)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      m.id,
      m.channelId,
      m.authorId,
      m.authorTag,
      m.content,
      JSON.stringify(m.attachments),
      m.created,
    );
  }

  private toMessage = (r: Row): CachedMessage => ({
    id: String(r.id),
    channelId: String(r.channel_id),
    authorId: String(r.author_id),
    authorTag: String(r.author_tag),
    content: String(r.content),
    attachments: JSON.parse(String(r.attachments)) as string[],
    created: Number(r.created),
  });

  message(id: string) {
    const r = this.first("SELECT * FROM messages WHERE id = ?", id);
    return r ? this.toMessage(r) : null;
  }

  /** Takes the copies out (they were deleted on Discord too). */
  takeMessages(ids: string[]) {
    const out: CachedMessage[] = [];
    for (const id of ids) {
      const r = this.first("DELETE FROM messages WHERE id = ? RETURNING *", id);
      if (r) out.push(this.toMessage(r));
    }
    return out.sort((a, b) => a.created - b.created);
  }

  updateMessage(id: string, content: string) {
    this.sql.exec("UPDATE messages SET content = ? WHERE id = ?", content, id);
  }

  pruneMessages(now: number) {
    this.sql.exec("DELETE FROM messages WHERE created < ?", now - MESSAGE_TTL_MS);
  }

  // Things done once: profile names and pictures already checked, reports already sent or handled.

  seen(key: string) {
    return !!this.first("SELECT 1 AS x FROM ai_seen WHERE key = ?", key);
  }

  markSeen(key: string, now: number) {
    this.sql.exec("INSERT OR REPLACE INTO ai_seen (key, at) VALUES (?, ?)", key, now);
  }

  forget(key: string) {
    this.sql.exec("DELETE FROM ai_seen WHERE key = ?", key);
  }

  /** Forgets old checks, so a profile is looked at again now and then. */
  pruneSeen(now: number) {
    this.sql.exec("DELETE FROM ai_seen WHERE at < ?", now - SEEN_TTL_MS);
  }

  // Console: what the bot did and what went wrong, for the admin console's log view.

  addLine(line: Omit<ConsoleLine, "id">) {
    this.sql.exec(
      "INSERT INTO console (at, level, source, message) VALUES (?, ?, ?, ?)",
      line.at,
      line.level,
      line.source.slice(0, 40),
      line.message.slice(0, 1000),
    );
  }

  /** Newest first; `after` returns only lines newer than that id, for live updates. */
  lines(opts: { after?: number; before?: number; limit?: number } = {}): ConsoleLine[] {
    const limit = Math.min(Math.max(opts.limit ?? 200, 1), 500);
    return this.all(
      `SELECT id, at, level, source, message FROM console
       WHERE id > ? AND id < ? ORDER BY id DESC LIMIT ?`,
      opts.after ?? 0,
      opts.before ?? Number.MAX_SAFE_INTEGER,
      limit,
    ).map((r) => ({
      id: Number(r.id),
      at: Number(r.at),
      level: String(r.level) as ConsoleLevel,
      source: String(r.source),
      message: String(r.message),
    }));
  }

  clearLines() {
    this.sql.exec("DELETE FROM console");
  }

  /** Keeps the console to the last CONSOLE_KEEP lines and CONSOLE_TTL_MS. */
  pruneLines(now: number) {
    this.sql.exec("DELETE FROM console WHERE at < ?", now - CONSOLE_TTL_MS);
    this.sql.exec(
      "DELETE FROM console WHERE id <= (SELECT max(id) FROM console) - ?",
      CONSOLE_KEEP,
    );
  }

  messageCount() {
    return Number(this.first("SELECT count(*) AS n FROM messages")?.n ?? 0);
  }

  // Levels

  level(userId: string) {
    const r = this.first("SELECT * FROM levels WHERE user_id = ?", userId);
    return r ? { xp: Number(r.xp), last: Number(r.last), tag: String(r.tag) } : null;
  }

  setXp(userId: string, tag: string, xp: number, last: number) {
    this.sql.exec(
      `INSERT INTO levels (user_id, tag, xp, last) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET tag = excluded.tag, xp = excluded.xp, last = excluded.last`,
      userId,
      tag,
      xp,
      last,
    );
  }

  resetXp(userId: string) {
    this.sql.exec("DELETE FROM levels WHERE user_id = ?", userId);
  }

  rankOf(xp: number) {
    return Number(this.first("SELECT count(*) AS n FROM levels WHERE xp > ?", xp)?.n ?? 0) + 1;
  }

  levelCount() {
    return Number(this.first("SELECT count(*) AS n FROM levels")?.n ?? 0);
  }

  top(limit = 10, offset = 0) {
    return this.all(
      "SELECT * FROM levels ORDER BY xp DESC, user_id LIMIT ? OFFSET ?",
      limit,
      offset,
    ).map((r) => ({
      userId: String(r.user_id),
      tag: String(r.tag),
      xp: Number(r.xp),
    }));
  }

  // Reminders

  addReminder(userId: string, channelId: string, text: string, due: number, now: number) {
    this.sql.exec(
      "INSERT INTO reminders (user_id, channel_id, text, due, created) VALUES (?, ?, ?, ?, ?)",
      userId,
      channelId,
      text,
      due,
      now,
    );
  }

  reminderCount(userId: string) {
    return Number(
      this.first("SELECT count(*) AS n FROM reminders WHERE user_id = ?", userId)?.n ?? 0,
    );
  }

  reminders(userId: string) {
    return this.all("SELECT * FROM reminders WHERE user_id = ? ORDER BY due", userId).map((r) => ({
      id: Number(r.id),
      text: String(r.text),
      due: Number(r.due),
    }));
  }

  cancelReminder(userId: string, id: number) {
    this.sql.exec("DELETE FROM reminders WHERE id = ? AND user_id = ?", id, userId);
  }

  takeDueReminders(now: number) {
    return this.all("DELETE FROM reminders WHERE due <= ? RETURNING *", now).map((r) => ({
      userId: String(r.user_id),
      channelId: String(r.channel_id),
      text: String(r.text),
      created: Number(r.created),
    }));
  }

  // Giveaways

  addGiveaway(g: {
    messageId: string;
    channelId: string;
    prize: string;
    winners: number;
    ends: number;
    hostId: string;
  }) {
    this.sql.exec(
      "INSERT INTO giveaways (message_id, channel_id, prize, winners, ends, host_id) VALUES (?, ?, ?, ?, ?, ?)",
      g.messageId,
      g.channelId,
      g.prize,
      g.winners,
      g.ends,
      g.hostId,
    );
  }

  private toGiveaway = (r: Row) => ({
    messageId: String(r.message_id),
    channelId: String(r.channel_id),
    prize: String(r.prize),
    winners: Number(r.winners),
    ends: Number(r.ends),
    hostId: String(r.host_id),
    ended: Number(r.ended) === 1,
    winnerIds: JSON.parse(String(r.winner_ids)) as string[],
  });

  giveaway(messageId: string) {
    const r = this.first("SELECT * FROM giveaways WHERE message_id = ?", messageId);
    return r ? this.toGiveaway(r) : null;
  }

  recentGiveaways(limit = 100) {
    return this.all("SELECT * FROM giveaways ORDER BY ends DESC LIMIT ?", limit).map(
      this.toGiveaway,
    );
  }

  dueGiveaways(now: number) {
    return this.all("SELECT * FROM giveaways WHERE ended = 0 AND ends <= ?", now).map(
      this.toGiveaway,
    );
  }

  endGiveaway(messageId: string, winnerIds: string[]) {
    this.sql.exec(
      "UPDATE giveaways SET ended = 1, winner_ids = ? WHERE message_id = ?",
      JSON.stringify(winnerIds),
      messageId,
    );
  }

  /** Adds an entry. False when they'd already entered. */
  enter(messageId: string, userId: string) {
    return (
      this.all(
        "INSERT OR IGNORE INTO entries (message_id, user_id) VALUES (?, ?) RETURNING user_id",
        messageId,
        userId,
      ).length > 0
    );
  }

  leave(messageId: string, userId: string) {
    this.sql.exec("DELETE FROM entries WHERE message_id = ? AND user_id = ?", messageId, userId);
  }

  entries(messageId: string) {
    return this.all("SELECT user_id FROM entries WHERE message_id = ?", messageId).map((r) =>
      String(r.user_id),
    );
  }

  // Tickets

  /** Taken straight away, so two tickets opened at the same moment never share a number. */
  nextTicketNumber() {
    const used = Number(this.first("SELECT max(number) AS n FROM tickets")?.n ?? 0);
    return Number(
      this.first(
        `INSERT INTO counters (name, value) VALUES ('ticket', ?)
         ON CONFLICT (name) DO UPDATE SET value = max(value + 1, excluded.value) RETURNING value`,
        used + 1,
      )?.value,
    );
  }

  /** Marks who's handling a ticket, or null for nobody. */
  claimTicket(channelId: string, userId: string | null) {
    if (userId)
      this.sql.exec(
        "INSERT OR REPLACE INTO ticket_claims (channel_id, user_id) VALUES (?, ?)",
        channelId,
        userId,
      );
    else this.sql.exec("DELETE FROM ticket_claims WHERE channel_id = ?", channelId);
  }

  ticketClaim(channelId: string) {
    const r = this.first("SELECT user_id FROM ticket_claims WHERE channel_id = ?", channelId);
    return r ? String(r.user_id) : null;
  }

  addTicket(channelId: string, number: number, userId: string, subject: string, now: number) {
    this.sql.exec(
      "INSERT INTO tickets (channel_id, number, user_id, subject, created) VALUES (?, ?, ?, ?, ?)",
      channelId,
      number,
      userId,
      subject,
      now,
    );
  }

  ticket(channelId: string) {
    const r = this.first(
      "SELECT * FROM tickets WHERE channel_id = ? AND closed IS NULL",
      channelId,
    );
    return r
      ? {
          channelId: String(r.channel_id),
          number: Number(r.number),
          userId: String(r.user_id),
          subject: String(r.subject),
          created: Number(r.created),
        }
      : null;
  }

  openTickets(userId: string) {
    return this.all(
      "SELECT channel_id FROM tickets WHERE user_id = ? AND closed IS NULL",
      userId,
    ).map((r) => String(r.channel_id));
  }

  closeTicket(channelId: string, now: number) {
    this.sql.exec(
      "UPDATE tickets SET closed = ? WHERE channel_id = ? AND closed IS NULL",
      now,
      channelId,
    );
    this.claimTicket(channelId, null);
  }

  openTicketCount() {
    return Number(this.first("SELECT count(*) AS n FROM tickets WHERE closed IS NULL")?.n ?? 0);
  }
}
