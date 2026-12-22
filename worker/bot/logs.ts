import type { Upload } from "../../src/lib/discord-bot/api";
import {
  avatarUrl,
  clip,
  COLOR,
  quote,
  tag,
  transcript,
  type Embed,
} from "../../src/lib/discord-bot/format";
import { formatDuration, snowflakeTime, stamp } from "../../src/lib/discord-bot/time";
import type { Bot } from "./bot";
import type { Channel, Member, Message, Role, User } from "./types";
import { icon } from "../../src/lib/discord-bot/emoji";

/** Accounts younger than this get a warning sign in the join log. */
const NEW_ACCOUNT_MS = 7 * 86_400_000;

const CHANNEL_KIND: Record<number, string> = {
  0: "Text channel",
  2: "Voice channel",
  4: "Category",
  5: "Announcement channel",
  13: "Stage",
  15: "Forum",
};

/** Posts to the server-log channel when that kind of event is switched on. */
export async function logEvent(
  bot: Bot,
  kind: "messages" | "members" | "server",
  embed: Embed,
  files?: Upload[],
) {
  const logs = bot.config.logs;
  if (!logs.channel || !logs[kind]) return null;
  return bot.post(
    logs.channel,
    { embeds: [{ timestamp: new Date().toISOString(), ...embed }] },
    files,
  );
}

const ignored = (bot: Bot, channelId: string) =>
  bot.config.logs.ignoredChannels.includes(channelId) ||
  channelId === bot.config.logs.channel ||
  channelId === bot.config.moderation.logChannel;

/** Keeps a copy of messages (for 7 days) so deletes and edits can show what was there. */
function remember(bot: Bot, m: Message) {
  if (!bot.config.logs.channel || !bot.config.logs.messages || ignored(bot, m.channel_id)) return;
  bot.store.saveMessage({
    id: m.id,
    channelId: m.channel_id,
    authorId: m.author.id,
    authorTag: tag(m.author),
    content: m.content ?? "",
    attachments: (m.attachments ?? []).map((a) => a.url),
    created: Date.parse(m.timestamp) || Date.now(),
  });
}

function roleDiff(bot: Bot, before: string[] | undefined, after: string[]) {
  if (!before) return null;
  const added = after.filter((r) => !before.includes(r));
  const removed = before.filter((r) => !after.includes(r));
  if (!added.length && !removed.length) return null;
  return [
    ...added.map((r) => `${icon("rf_add")} <@&${r}>`),
    ...removed.map((r) => `${icon("rf_remove")} <@&${r}> (${bot.guild?.roleName(r)})`),
  ].join("\n");
}

/** Every gateway event the logs care about. Also keeps the server cache current. */
export async function onLogEvent(bot: Bot, t: string, d: unknown) {
  const g = bot.guild!;
  switch (t) {
    case "MESSAGE_CREATE":
      return remember(bot, d as Message);

    case "MESSAGE_UPDATE": {
      const m = d as Partial<Message> & { id: string; channel_id: string };
      if (m.content === undefined || m.author?.bot || ignored(bot, m.channel_id)) return;
      const before = bot.store.message(m.id);
      if (!before || before.content === m.content) return;
      bot.store.updateMessage(m.id, m.content);
      return logEvent(bot, "messages", {
        author: {
          name: `${before.authorTag} edited a message`,
          icon_url: m.author ? avatarUrl(m.author, 64) : undefined,
        },
        description: `In <#${m.channel_id}> · [Jump to it](https://discord.com/channels/${g.id}/${m.channel_id}/${m.id})`,
        color: COLOR.blue,
        fields: [
          { name: "Before", value: quote(before.content, 1000) },
          { name: "After", value: quote(m.content, 1000) },
        ],
        footer: { text: `Member ID ${before.authorId}` },
      });
    }

    case "MESSAGE_DELETE": {
      const m = d as { id: string; channel_id: string };
      if (ignored(bot, m.channel_id)) return;
      const [before] = bot.store.takeMessages([m.id]);
      if (!before) return; // Not one we kept (a bot's, or older than 7 days).
      return logEvent(bot, "messages", {
        author: { name: `${before.authorTag}'s message was deleted` },
        description: `In <#${m.channel_id}> · sent ${stamp(before.created, "R")}\n\n${quote(before.content, 3500)}`,
        color: COLOR.red,
        fields: before.attachments.length
          ? [{ name: "Attachments", value: clip(before.attachments.join("\n"), 1000) }]
          : undefined,
        footer: { text: `Member ID ${before.authorId}` },
      });
    }

    case "MESSAGE_DELETE_BULK": {
      const m = d as { ids: string[]; channel_id: string };
      if (ignored(bot, m.channel_id)) return;
      const kept = bot.store.takeMessages(m.ids);
      return logEvent(
        bot,
        "messages",
        {
          title: `${m.ids.length} messages deleted`,
          description: `In <#${m.channel_id}>${kept.length ? ` · ${kept.length} saved in the attached file` : ""}`,
          color: COLOR.red,
        },
        kept.length
          ? [
              {
                name: `deleted-${m.channel_id}.txt`,
                data: transcript(
                  kept,
                  `Messages deleted in #${g.channels.get(m.channel_id)?.name ?? m.channel_id}`,
                ),
              },
            ]
          : undefined,
      );
    }

    case "GUILD_MEMBER_ADD": {
      const m = d as Member & { user: User };
      g.rememberMember(m.user.id, m);
      if (g.memberCount !== null) g.memberCount++;
      const age = Date.now() - snowflakeTime(m.user.id);
      return logEvent(bot, "members", {
        author: { name: `${tag(m.user)} joined`, icon_url: avatarUrl(m.user, 64) },
        description: `${icon("rf_join")} <@${m.user.id}>${g.memberCount ? ` · member #${g.memberCount}` : ""}`,
        color: COLOR.green,
        fields: [
          {
            name: "Account created",
            value: `${stamp(snowflakeTime(m.user.id), "D")} (${formatDuration(age)} ago)${age < NEW_ACCOUNT_MS ? ` ${icon("rf_warning")} new account` : ""}`,
          },
        ],
        footer: { text: `Member ID ${m.user.id}` },
      });
    }

    case "GUILD_MEMBER_REMOVE": {
      const m = d as { user: User };
      const known = g.members.get(m.user.id);
      g.members.delete(m.user.id);
      if (g.memberCount !== null) g.memberCount = Math.max(0, g.memberCount - 1);
      const roles = known?.roles.filter((r) => r !== g.id) ?? [];
      return logEvent(bot, "members", {
        author: { name: `${tag(m.user)} left`, icon_url: avatarUrl(m.user, 64) },
        description: `${icon("rf_leave")} <@${m.user.id}>${known?.joined ? ` · joined ${stamp(Date.parse(known.joined), "R")}` : ""}`,
        color: COLOR.gray,
        fields: roles.length
          ? [{ name: "Roles", value: clip(roles.map((r) => `<@&${r}>`).join(" "), 1000) }]
          : undefined,
        footer: { text: `Member ID ${m.user.id}` },
      });
    }

    case "GUILD_MEMBER_UPDATE": {
      const m = d as Member & { user: User };
      const before = g.members.get(m.user.id);
      g.rememberMember(m.user.id, m);
      if (!before) return;
      const fields: { name: string; value: string }[] = [];
      if ((before.nick ?? null) !== (m.nick ?? null))
        fields.push({
          name: "Nickname",
          value: `${before.nick ?? "*none*"} → ${m.nick ?? "*none*"}`,
        });
      const roles = roleDiff(bot, before.roles, m.roles);
      if (roles) fields.push({ name: "Roles", value: clip(roles, 1000) });
      if (!fields.length) return;
      return logEvent(bot, "members", {
        author: { name: `${tag(m.user)} was updated`, icon_url: avatarUrl(m.user, 64) },
        description: `<@${m.user.id}>`,
        color: COLOR.blue,
        fields,
        footer: { text: `Member ID ${m.user.id}` },
      });
    }

    case "GUILD_BAN_ADD":
    case "GUILD_BAN_REMOVE": {
      const b = d as { user: User };
      const banned = t === "GUILD_BAN_ADD";
      return logEvent(bot, "members", {
        author: {
          name: `${tag(b.user)} was ${banned ? "banned" : "unbanned"}`,
          icon_url: avatarUrl(b.user, 64),
        },
        description: `<@${b.user.id}>`,
        color: banned ? COLOR.red : COLOR.green,
        footer: { text: `Member ID ${b.user.id}` },
      });
    }

    case "CHANNEL_CREATE":
    case "CHANNEL_UPDATE":
    case "CHANNEL_DELETE": {
      const c = d as Channel;
      const before = g.channels.get(c.id);
      if (t === "CHANNEL_DELETE") g.channels.delete(c.id);
      else g.channels.set(c.id, c);
      const kind = CHANNEL_KIND[c.type] ?? "Channel";
      if (t === "CHANNEL_UPDATE") {
        if (!before || before.name === c.name) return;
        return logEvent(bot, "server", {
          title: `${kind} renamed`,
          description: `<#${c.id}>: **${before.name}** → **${c.name}**`,
          color: COLOR.blue,
        });
      }
      return logEvent(bot, "server", {
        title: `${kind} ${t === "CHANNEL_CREATE" ? "created" : "deleted"}`,
        description: t === "CHANNEL_CREATE" ? `<#${c.id}> (${c.name})` : `**#${c.name}**`,
        color: t === "CHANNEL_CREATE" ? COLOR.green : COLOR.red,
      });
    }

    case "GUILD_ROLE_CREATE":
    case "GUILD_ROLE_UPDATE": {
      const r = (d as { role: Role }).role;
      const before = g.roles.get(r.id);
      g.roles.set(r.id, r);
      if (t === "GUILD_ROLE_UPDATE") {
        if (!before || before.name === r.name) return;
        return logEvent(bot, "server", {
          title: "Role renamed",
          description: `<@&${r.id}>: **${before.name}** → **${r.name}**`,
          color: COLOR.blue,
        });
      }
      return logEvent(bot, "server", {
        title: "Role created",
        description: `<@&${r.id}> (${r.name})`,
        color: COLOR.green,
      });
    }

    case "GUILD_ROLE_DELETE": {
      const id = (d as { role_id: string }).role_id;
      const before = g.roles.get(id);
      g.roles.delete(id);
      return logEvent(bot, "server", {
        title: "Role deleted",
        description: `**${before?.name ?? id}**`,
        color: COLOR.red,
      });
    }
  }
}
