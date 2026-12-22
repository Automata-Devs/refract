import { detail } from "../../src/lib/discord-bot/api";
import { avatarUrl, COLOR, done, problem, tag } from "../../src/lib/discord-bot/format";
import {
  bar,
  levelFor,
  levelMessage,
  rewardRoles,
  rollXp,
  totalXpFor,
  XP_COOLDOWN_MS,
} from "../../src/lib/discord-bot/levels";
import { privately, readOptions, reply, type Bot } from "./bot";
import type { Interaction, Message, Reply } from "./types";
import { icon } from "../../src/lib/discord-bot/emoji";

/** Gives and takes reward roles to match a member's level. */
async function applyRewards(bot: Bot, userId: string, level: number, current: string[] | null) {
  const { rewards, stackRewards } = bot.config.leveling;
  if (!rewards.length) return;
  const { keep, drop } = rewardRoles(level, rewards, stackRewards);
  const guildId = bot.config.guildId!;
  const has = (r: string) => current?.includes(r);
  const reason = `Level ${level}`;
  for (const r of keep)
    if (!has(r))
      await bot
        .api("PUT", `/guilds/${guildId}/members/${userId}/roles/${r}`, undefined, { reason })
        .catch((e) => bot.say("warn", "leveling", `Couldn't give a level role: ${detail(e)}`));
  for (const r of drop)
    if (current === null || has(r))
      await bot
        .api("DELETE", `/guilds/${guildId}/members/${userId}/roles/${r}`, undefined, { reason })
        .catch(() => undefined);
}

/** XP for a message, a level-up announcement and reward roles. */
export async function onLevelMessage(bot: Bot, m: Message) {
  const l = bot.config.leveling;
  if (!l.enabled || l.ignoredChannels.includes(m.channel_id)) return;
  const roles = m.member?.roles ?? [];
  if (roles.some((r) => l.noXpRoles.includes(r))) return;
  const now = Date.now();
  const row = bot.store.level(m.author.id);
  if (row && now - row.last < XP_COOLDOWN_MS) return;
  const before = row?.xp ?? 0;
  const after = before + rollXp();
  bot.store.setXp(m.author.id, tag(m.author), after, now);
  const was = levelFor(before).level;
  const is = levelFor(after).level;
  if (is <= was) return;
  if (l.announce !== "off") {
    const channel = l.announce === "channel" && l.channel ? l.channel : m.channel_id;
    await bot.post(channel, {
      content: `${icon("rf_levelup")} ${levelMessage(
        l.message,
        m.author.id,
        m.member?.nick ?? m.author.global_name ?? m.author.username,
        is,
      )}`,
      allowed_mentions: { users: [m.author.id] },
    });
  }
  await applyRewards(bot, m.author.id, is, roles);
}

export async function levelCommand(bot: Bot, name: string, i: Interaction): Promise<Reply | null> {
  const o = readOptions(i);
  const me = bot.invoker(i);
  switch (name) {
    case "rank": {
      if (!bot.config.leveling.enabled)
        return privately(problem("Leveling is switched off in this server."));
      const target = o.user("user") ?? { id: me.id, user: me.user, member: null };
      const row = bot.store.level(target.id);
      if (!row)
        return privately(
          problem(
            `${target.id === me.id ? "You haven't" : `${tag(target.user)} hasn't`} earned any XP yet.`,
          ),
        );
      const { level, into, needed } = levelFor(row.xp);
      return reply({
        embeds: [
          {
            author: { name: tag(target.user), icon_url: avatarUrl(target.user, 64) },
            color: COLOR.brand,
            fields: [
              { name: "Level", value: `**${level}**`, inline: true },
              { name: "Rank", value: `#${bot.store.rankOf(row.xp)}`, inline: true },
              { name: "Total XP", value: row.xp.toLocaleString("en-US"), inline: true },
              {
                name: `Progress to level ${level + 1}`,
                value: `${bar(into, needed)} ${into}/${needed} XP`,
              },
            ],
          },
        ],
        allowed_mentions: { parse: [] },
      });
    }
    case "leaderboard": {
      if (!bot.config.leveling.enabled)
        return privately(problem("Leveling is switched off in this server."));
      const top = bot.store.top(10);
      const medal = [icon("rf_first"), icon("rf_second"), icon("rf_third")];
      return reply({
        embeds: [
          {
            title: `${bot.guild!.name} leaderboard`,
            color: COLOR.brand,
            description: top.length
              ? top
                  .map(
                    (r, n) =>
                      `${medal[n] ?? `\`${n + 1}.\``} <@${r.userId}> · level **${levelFor(r.xp).level}** · ${r.xp.toLocaleString("en-US")} XP`,
                  )
                  .join("\n")
              : "Nobody has earned XP yet. Start chatting!",
          },
        ],
        allowed_mentions: { parse: [] },
      });
    }
    case "xp": {
      const target = o.user("user");
      if (!target) return privately(problem("Pick someone."));
      if (o.sub === "set") {
        const level = o.number("level") ?? 0;
        bot.store.setXp(target.id, tag(target.user), totalXpFor(level), 0);
        if (target.member) await applyRewards(bot, target.id, level, target.member.roles);
        return privately(done(`<@${target.id}> is now level ${level}.`));
      }
      if (o.sub === "reset") {
        bot.store.resetXp(target.id);
        if (target.member) await applyRewards(bot, target.id, 0, target.member.roles);
        return privately(done(`<@${target.id}>'s XP was reset.`));
      }
      return null;
    }
    default:
      return null;
  }
}
