import { detail } from "../../src/lib/discord-bot/api";
import {
  avatarUrl,
  clip,
  COLOR,
  done,
  EPHEMERAL,
  pickWinners,
  pollAnswers,
  problem,
  tag,
  type Embed,
  type MessageData,
} from "../../src/lib/discord-bot/format";
import {
  formatDuration,
  parseDuration,
  snowflakeTime,
  stamp,
} from "../../src/lib/discord-bot/time";
import { privately, readOptions, reply, type Bot } from "./bot";
import { REPLY, type Interaction, type Reply } from "./types";
import { buttonIcon, icon } from "../../src/lib/discord-bot/emoji";

const MAX_REMINDER_MS = 365 * 86_400_000;
const MAX_GIVEAWAY_MS = 60 * 86_400_000;
const REMINDERS_PER_PERSON = 25;

// Giveaways

function giveawayEmbed(
  g: { prize: string; winners: number; ends: number; hostId: string },
  result?: string[],
): Embed {
  const ended = result !== undefined;
  return {
    title: clip(g.prize, 200),
    description: ended
      ? `${result.length ? `**Winner${result.length === 1 ? "" : "s"}:** ${result.map((w) => `<@${w}>`).join(", ")}` : "Nobody entered, so there's no winner."}\nEnded ${stamp(g.ends, "R")} · hosted by <@${g.hostId}>`
      : `${icon("gift")} Press **Enter** to join!\n**Winners:** ${g.winners}\n**Ends:** ${stamp(g.ends, "R")} (${stamp(g.ends)})\nHosted by <@${g.hostId}>`,
    color: ended ? COLOR.gray : COLOR.brand,
  };
}

const enterButton = (disabled = false) => [
  {
    type: 1,
    components: [
      {
        type: 2,
        style: 1,
        label: disabled ? "Ended" : "Enter",
        ...buttonIcon("gift"),
        custom_id: "giveaway:enter",
        disabled,
      },
    ],
  },
];

/** Picks winners, updates the post and announces them. */
async function finishGiveaway(bot: Bot, messageId: string, reroll = false) {
  const g = bot.store.giveaway(messageId);
  if (!g) throw new Error("That isn't one of the bot's giveaways.");
  const entries = bot.store.entries(messageId);
  // A reroll skips the earlier winners when there are enough others.
  const pool =
    reroll && entries.length > g.winnerIds.length
      ? entries.filter((e) => !g.winnerIds.includes(e))
      : entries;
  const winners = pickWinners(
    pool,
    g.winners,
    () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
  );
  bot.store.endGiveaway(messageId, winners);
  const ends = reroll ? g.ends : Math.min(g.ends, Date.now());
  // The winners are picked and saved: a post that can't be updated mustn't keep them from hearing.
  const edit = bot.api("PATCH", `/channels/${g.channelId}/messages/${messageId}`, {
    embeds: [
      {
        ...giveawayEmbed({ ...g, ends }, winners),
        footer: { text: `${entries.length} entr${entries.length === 1 ? "y" : "ies"}` },
      },
    ],
    components: enterButton(true),
  });
  await edit.catch((error) => bot.say("warn", "giveaways", `Post not updated: ${detail(error)}`));
  await bot.post(g.channelId, {
    content: winners.length
      ? `${icon("party")} ${reroll ? "New winner" : "Congratulations"}${winners.length === 1 ? "" : "s"} ${winners.map((w) => `<@${w}>`).join(", ")}! You won **${clip(g.prize, 200)}**.`
      : `The giveaway for **${clip(g.prize, 200)}** ended with no entries.`,
    allowed_mentions: { users: winners },
    message_reference: { message_id: messageId, fail_if_not_exists: false },
  } as MessageData);
  return winners;
}

export async function giveawayTick(bot: Bot, now: number) {
  for (const g of bot.store.dueGiveaways(now)) {
    await finishGiveaway(bot, g.messageId).catch((error) =>
      bot.say("warn", "giveaways", `A giveaway couldn't end: ${detail(error)}`),
    );
  }
}

/** Suggests giveaways while a message ID is being typed: running ones to end, ended ones to reroll. */
export const giveawayChoices = (bot: Bot, ended: boolean, typed: string) =>
  bot.store
    .recentGiveaways()
    .filter(
      (g) =>
        g.ended === ended &&
        (g.prize.toLowerCase().includes(typed.toLowerCase()) || g.messageId.startsWith(typed)),
    )
    .map((g) => ({ name: g.prize, value: g.messageId }));

// Reminders

export async function reminderTick(bot: Bot, now: number) {
  for (const r of bot.store.takeDueReminders(now)) {
    const data: MessageData = {
      content: `${icon("alarm")} <@${r.userId}>, you asked me ${stamp(r.created, "R")} to remind you:\n> ${clip(r.text, 1500).replace(/\n/g, "\n> ")}`,
      allowed_mentions: { users: [r.userId] },
    };
    const sent = await bot.post(r.channelId, data);
    if (!sent) await bot.dm(r.userId, data);
  }
}

/** Someone's waiting reminders, with a menu to cancel one. */
function reminderList(bot: Bot, userId: string): MessageData {
  const list = bot.store.reminders(userId);
  if (!list.length)
    return { content: "You have no reminders waiting. Set one with `/remind`.", components: [] };
  return {
    content: "",
    embeds: [
      {
        title: "Your reminders",
        color: COLOR.brand,
        description: list.map((r) => `${stamp(r.due, "R")} ${clip(r.text, 120)}`).join("\n"),
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: "reminder:cancel",
            placeholder: "Cancel a reminder",
            options: list.slice(0, 25).map((r) => ({
              label: clip(r.text.replace(/\s+/g, " "), 100),
              value: String(r.id),
            })),
          },
        ],
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

// Commands

function info(bot: Bot): MessageData {
  const g = bot.guild!;
  const channels = [...g.channels.values()];
  const count = (types: number[]) => channels.filter((c) => types.includes(c.type)).length;
  return {
    embeds: [
      {
        title: g.name,
        color: COLOR.brand,
        thumbnail: g.icon
          ? { url: `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=256` }
          : undefined,
        fields: [
          { name: "Owner", value: `<@${g.ownerId}>`, inline: true },
          {
            name: "Members",
            value: g.memberCount?.toLocaleString("en-US") ?? "Unknown",
            inline: true,
          },
          { name: "Created", value: stamp(snowflakeTime(g.id), "D"), inline: true },
          {
            name: "Channels",
            value: `${count([0, 5, 15])} text · ${count([2, 13])} voice`,
            inline: true,
          },
          { name: "Roles", value: String(g.roles.size - 1), inline: true },
          {
            name: "Boosts",
            value: `Level ${g.boostTier} · ${g.boosts} boost${g.boosts === 1 ? "" : "s"}`,
            inline: true,
          },
        ],
        footer: { text: `Server ID ${g.id}` },
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

export async function utilityCommand(
  bot: Bot,
  name: string,
  i: Interaction,
): Promise<Reply | null> {
  const o = readOptions(i);
  const me = bot.invoker(i);
  switch (name) {
    case "poll": {
      const answers = pollAnswers(o.string("answers") ?? "");
      if (!answers)
        return privately(
          problem("Give 2 to 10 different answers split with `|`, each up to 55 characters."),
        );
      return reply({
        poll: {
          question: { text: clip(o.string("question") ?? "", 300) },
          answers: answers.map((text) => ({ poll_media: { text } })),
          duration: o.number("hours") ?? 24,
          allow_multiselect: o.bool("multiple") ?? false,
        },
      });
    }

    case "remind": {
      const ms = parseDuration(o.string("in") ?? "");
      if (!ms || ms < 30_000) return privately(problem("Say when, like `10m`, `2h` or `3d`."));
      if (ms > MAX_REMINDER_MS) return privately(problem("Reminders can be at most a year away."));
      if (bot.store.reminderCount(me.id) >= REMINDERS_PER_PERSON)
        return privately(problem(`You can have up to ${REMINDERS_PER_PERSON} reminders waiting.`));
      const due = Date.now() + ms;
      bot.store.addReminder(me.id, i.channel_id!, o.string("about") ?? "", due, Date.now());
      return privately(done(`I'll remind you ${stamp(due, "R")} (in ${formatDuration(ms)}).`));
    }

    case "reminders":
      return privately(reminderList(bot, me.id));

    case "giveaway": {
      if (o.sub === "start") {
        const ms = parseDuration(o.string("duration") ?? "");
        if (!ms || ms < 60_000)
          return privately(problem("Give a duration of at least a minute, like `1h` or `3d`."));
        if (ms > MAX_GIVEAWAY_MS)
          return privately(problem("Giveaways can run for at most 60 days."));
        const channelId = o.channel("channel") ?? i.channel_id!;
        const g = {
          prize: o.string("prize") ?? "A prize",
          winners: o.number("winners") ?? 1,
          ends: Date.now() + ms,
          hostId: me.id,
        };
        return bot.later(i, async () => {
          const msg = await bot.send(channelId, {
            embeds: [giveawayEmbed(g)],
            components: enterButton(),
          });
          bot.store.addGiveaway({ ...g, messageId: msg.id, channelId });
          return done(`Giveaway started in <#${channelId}>. It ends ${stamp(g.ends, "R")}.`);
        });
      }
      const messageId = o.string("message_id")?.match(/\d{15,22}$/)?.[0] ?? "";
      const g = bot.store.giveaway(messageId);
      if (!g)
        return privately(
          problem("That isn't one of the bot's giveaways. Copy the giveaway message's ID."),
        );
      if (o.sub === "end") {
        if (g.ended)
          return privately(
            problem("That giveaway already ended. Use `/giveaway reroll` for new winners."),
          );
        return bot.later(i, async () => {
          const winners = await finishGiveaway(bot, messageId);
          return done(
            winners.length
              ? `Ended. Winner${winners.length === 1 ? "" : "s"}: ${winners.map((w) => `<@${w}>`).join(", ")}`
              : "Ended with no entries.",
          );
        });
      }
      if (o.sub === "reroll") {
        if (!g.ended)
          return privately(problem("That giveaway is still running. Use `/giveaway end` first."));
        return bot.later(i, async () => {
          const winners = await finishGiveaway(bot, messageId, true);
          return done(
            winners.length
              ? `New winner${winners.length === 1 ? "" : "s"}: ${winners.map((w) => `<@${w}>`).join(", ")}`
              : "Nobody entered.",
          );
        });
      }
      return null;
    }

    case "announce": {
      const channelId = o.channel("channel")!;
      const role = o.role("ping") ?? "0";
      return {
        type: REPLY.MODAL,
        data: {
          custom_id: `announce:${channelId}:${role}`,
          title: "New announcement",
          components: [
            {
              type: 1,
              components: [
                {
                  type: 4,
                  custom_id: "title",
                  label: "Title",
                  style: 1,
                  max_length: 200,
                  required: false,
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 4,
                  custom_id: "body",
                  label: "Message",
                  style: 2,
                  max_length: 4000,
                  required: true,
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 4,
                  custom_id: "image",
                  label: "Image link (optional)",
                  style: 1,
                  max_length: 500,
                  required: false,
                  placeholder: "https://…",
                },
              ],
            },
          ],
        },
      };
    }

    case "serverinfo":
      return reply(info(bot));

    case "userinfo": {
      const target = o.user("user") ?? { id: me.id, user: me.user, member: i.member ?? null };
      const m = target.member;
      const roles = (m?.roles ?? []).filter((r) => r !== bot.guild!.id);
      const timedOut =
        m?.communication_disabled_until && Date.parse(m.communication_disabled_until) > Date.now();
      const fields = [
        { name: "Account created", value: stamp(snowflakeTime(target.id), "D"), inline: true },
        ...(m?.joined_at
          ? [{ name: "Joined server", value: stamp(Date.parse(m.joined_at), "D"), inline: true }]
          : []),
        ...(m?.premium_since
          ? [
              {
                name: "Boosting since",
                value: stamp(Date.parse(m.premium_since), "D"),
                inline: true,
              },
            ]
          : []),
        ...(timedOut
          ? [
              {
                name: "Timed out until",
                value: stamp(Date.parse(m!.communication_disabled_until!)),
                inline: true,
              },
            ]
          : []),
        {
          name: `Roles (${roles.length})`,
          value: roles.length
            ? clip(
                roles
                  .slice(0, 30)
                  .map((r) => `<@&${r}>`)
                  .join(" "),
                1000,
              )
            : "None",
        },
      ];
      if (!m) fields.push({ name: "Member", value: "Not in this server", inline: false });
      return reply({
        embeds: [
          {
            author: { name: tag(target.user), icon_url: avatarUrl(target.user, 64) },
            description: `<@${target.id}>${m?.nick ? ` · nickname **${m.nick}**` : ""}`,
            thumbnail: { url: avatarUrl(target.user, 256) },
            color: COLOR.brand,
            fields,
            footer: { text: `User ID ${target.id}` },
          },
        ],
        allowed_mentions: { parse: [] },
      });
    }

    case "avatar": {
      const target = o.user("user") ?? { id: me.id, user: me.user, member: null };
      return reply({
        embeds: [
          {
            title: `${tag(target.user)}'s avatar`,
            url: avatarUrl(target.user, 1024),
            image: { url: avatarUrl(target.user, 1024) },
            color: COLOR.brand,
          },
        ],
      });
    }

    default:
      return null;
  }
}

export async function utilityComponent(
  bot: Bot,
  id: string,
  i: Interaction,
): Promise<Reply | null> {
  const me = bot.invoker(i);
  if (id === "reminder:cancel") {
    bot.store.cancelReminder(me.id, Number(i.data?.values?.[0]));
    return { type: REPLY.UPDATE, data: { embeds: [], ...reminderList(bot, me.id) } };
  }
  if (id === "giveaway:enter") {
    const messageId = i.message?.id ?? "";
    const g = bot.store.giveaway(messageId);
    if (!g || g.ended) return privately(problem("This giveaway has ended."));
    if (bot.store.enter(messageId, me.id))
      return privately(done(`You're in! Winners are picked ${stamp(g.ends, "R")}.`));
    return {
      type: REPLY.MESSAGE,
      data: {
        content: "You've already entered this giveaway.",
        flags: EPHEMERAL,
        components: [
          {
            type: 1,
            components: [
              {
                type: 2,
                style: 2,
                label: "Leave giveaway",
                custom_id: `giveaway:leave:${messageId}`,
              },
            ],
          },
        ],
      },
    };
  }
  if (id.startsWith("giveaway:leave:")) {
    const messageId = id.split(":")[2];
    bot.store.leave(messageId, me.id);
    return { type: REPLY.UPDATE, data: { content: "You've left the giveaway.", components: [] } };
  }
  return null;
}

export async function utilityModal(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (!id.startsWith("announce:")) return null;
  const [, channelId, role] = id.split(":");
  const field = (name: string) =>
    i.data?.components
      ?.flatMap((r) => r.components)
      .find((c) => c.custom_id === name)
      ?.value?.trim() ?? "";
  const image = field("image");
  if (image && !/^https:\/\/\S+$/.test(image))
    return privately(problem("The image link has to start with https://."));
  return bot.later(i, async () => {
    const msg = await bot.send(channelId, {
      content: role !== "0" ? `<@&${role}>` : undefined,
      allowed_mentions: { roles: role !== "0" ? [role] : [] },
      embeds: [
        {
          title: field("title") || undefined,
          description: field("body"),
          color: COLOR.brand,
          image: image ? { url: image } : undefined,
          footer: { text: `Posted by ${bot.invoker(i).tag}` },
          timestamp: new Date().toISOString(),
        },
      ],
    });
    return done(
      `Posted in <#${channelId}>: https://discord.com/channels/${bot.config.guildId}/${channelId}/${msg.id}`,
    );
  });
}
