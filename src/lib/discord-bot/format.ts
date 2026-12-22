import { formatDuration, stamp } from "./time";
import { icon, type IconName } from "./emoji";

/** Embeds and messages the bot posts, kept pure so they can be tested. */

export const COLOR = {
  brand: 0xd4ff4f,
  red: 0xf05454,
  orange: 0xf0a254,
  yellow: 0xf5d04c,
  green: 0x4ade80,
  blue: 0x60a5fa,
  gray: 0x9ca3af,
} as const;

export const EPHEMERAL = 64;

export type User = {
  id: string;
  username: string;
  discriminator?: string;
  global_name?: string | null;
  avatar?: string | null;
  /** Only when Discord sends the full user, like from GET /users/{id}. */
  banner?: string | null;
  bot?: boolean;
};

export type Embed = {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  author?: { name: string; icon_url?: string };
  footer?: { text: string };
  thumbnail?: { url: string };
  image?: { url: string };
  timestamp?: string;
};

export type MessageData = {
  content?: string;
  embeds?: Embed[];
  components?: unknown[];
  flags?: number;
  allowed_mentions?: { parse?: string[]; users?: string[]; roles?: string[] };
  poll?: unknown;
};

/** "name" for new usernames, "name#1234" for old ones. */
export const tag = (u: Pick<User, "username" | "discriminator">) =>
  u.discriminator && u.discriminator !== "0" ? `${u.username}#${u.discriminator}` : u.username;

export function avatarUrl(u: Pick<User, "id" | "avatar">, size = 256) {
  if (u.avatar) {
    const ext = u.avatar.startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${ext}?size=${size}`;
  }
  const n = Number((BigInt(u.id) >> BigInt(22)) % BigInt(6));
  return `https://cdn.discordapp.com/embed/avatars/${n}.png`;
}

export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Text that can't ping anyone or break out of a code block. */
export const quote = (s: string, max = 1000) =>
  s ? clip(s.replace(/```/g, "`\u200b``"), max) : "*(no text)*";

/** A short private reply. */
export const say = (content: string, embeds?: Embed[]): MessageData => ({
  content,
  embeds,
  flags: EPHEMERAL,
  allowed_mentions: { parse: [] },
});

export const problem = (content: string): MessageData => say(`${icon("warning")} ${content}`);
export const done = (content: string): MessageData => say(`${icon("check")} ${content}`);

export type CaseKind = "ban" | "unban" | "kick" | "timeout" | "untimeout" | "warn" | "automod";

export type ModCase = {
  id: number;
  kind: CaseKind;
  userId: string;
  userTag: string;
  modId: string;
  modTag: string;
  reason: string | null;
  durationMs: number | null;
  created: number;
  active?: boolean;
};

const CASE_STYLE: Record<CaseKind, { label: string; color: number; verb: string }> = {
  ban: { label: "Ban", color: COLOR.red, verb: "banned from" },
  unban: { label: "Unban", color: COLOR.green, verb: "unbanned from" },
  kick: { label: "Kick", color: COLOR.orange, verb: "kicked from" },
  timeout: { label: "Timeout", color: COLOR.yellow, verb: "timed out in" },
  untimeout: { label: "Timeout ended", color: COLOR.green, verb: "no longer timed out in" },
  warn: { label: "Warning", color: COLOR.yellow, verb: "warned in" },
  automod: { label: "AI auto-mod", color: COLOR.orange, verb: "flagged by auto-mod in" },
};

const CASE_ICON: Record<CaseKind, IconName> = {
  ban: "ban",
  unban: "unlock",
  kick: "kick",
  timeout: "timeout",
  untimeout: "check",
  warn: "warning",
  automod: "shield",
};

/** The bot's emoji for a kind of case. */
export const caseIcon = (kind: CaseKind) => icon(CASE_ICON[kind]);

export const caseLabel = (kind: CaseKind) => CASE_STYLE[kind].label;

/** The mod-log entry for a case. */
export function caseEmbed(c: ModCase): Embed {
  const style = CASE_STYLE[c.kind];
  const fields: NonNullable<Embed["fields"]> = [
    { name: "Member", value: `<@${c.userId}> (${c.userTag})`, inline: true },
    { name: "Moderator", value: `<@${c.modId}> (${c.modTag})`, inline: true },
  ];
  if (c.durationMs)
    fields.push({ name: "Duration", value: formatDuration(c.durationMs), inline: true });
  fields.push({ name: "Reason", value: c.reason ? clip(c.reason, 1000) : "No reason given" });
  return {
    title: `Case #${c.id} · ${style.label}`,
    color: style.color,
    fields,
    footer: { text: `Member ID ${c.userId}` },
    timestamp: new Date(c.created).toISOString(),
  };
}

/** The DM a member gets about an action, so they know what happened and why. */
export function caseNotice(c: ModCase, server: string): MessageData {
  const style = CASE_STYLE[c.kind];
  const lines = [`${caseIcon(c.kind)} You were **${style.verb} ${server}**.`];
  if (c.durationMs) lines.push(`For: ${formatDuration(c.durationMs)}`);
  lines.push(`Reason: ${c.reason ? clip(c.reason, 1000) : "No reason given"}`);
  return {
    embeds: [{ title: style.label, description: lines.join("\n"), color: style.color }],
  };
}

/** One line per case, for /warnings list. */
export const caseLine = (c: ModCase) =>
  `\`#${c.id}\` **${caseLabel(c.kind)}**${c.active === false ? " (removed)" : ""} · ${stamp(c.created, "R")} by <@${c.modId}>${c.durationMs ? ` · ${formatDuration(c.durationMs)}` : ""}\n${c.reason ? clip(c.reason, 150) : "*No reason*"}`;

export type CachedMessage = {
  id: string;
  channelId: string;
  authorId: string;
  authorTag: string;
  content: string;
  attachments: string[];
  created: number;
};

/** Fills in a welcome or goodbye message: {user}, {name}, {server}, {count}. */
export const greeting = (
  template: string,
  v: { userId: string; name: string; server: string; count: number | null },
) =>
  template
    .replaceAll("{user}", `<@${v.userId}>`)
    .replaceAll("{server}", v.server)
    .replaceAll("{count}", v.count === null ? "?" : v.count.toLocaleString("en-US"))
    .replaceAll("{name}", v.name);

/** A plain-text record of messages, oldest first, for ticket transcripts and bulk deletes. */
export function transcript(
  messages: {
    authorTag: string;
    authorId: string;
    content: string;
    attachments: string[];
    created: number;
  }[],
  heading: string,
) {
  const lines = [heading, `${messages.length} messages`, ""];
  for (const m of messages) {
    const when = new Date(m.created).toISOString().replace("T", " ").slice(0, 16);
    lines.push(`[${when} UTC] ${m.authorTag} (${m.authorId}): ${m.content}`);
    for (const a of m.attachments) lines.push(`    attachment: ${a}`);
  }
  return lines.join("\n");
}

/** Ticket channel names: "ticket-0012-name". Discord allows lowercase letters, digits and dashes. */
export function ticketName(number: number, username: string) {
  const name = username
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 20);
  return `ticket-${String(number).padStart(4, "0")}${name ? `-${name}` : ""}`;
}

/** Answers for /poll: split on |, trimmed, 2–10 of them, 55 characters each (Discord's limits). */
export function pollAnswers(input: string): string[] | null {
  const answers = input
    .split("|")
    .map((a) => a.trim())
    .filter(Boolean);
  const unique = [...new Set(answers)];
  if (unique.length < 2 || unique.length > 10) return null;
  if (unique.some((a) => a.length > 55)) return null;
  return unique;
}

/** Picks `count` different entries at random. */
export function pickWinners(entries: string[], count: number, random = Math.random) {
  const pool = [...entries];
  const out: string[] = [];
  while (out.length < count && pool.length) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return out;
}
