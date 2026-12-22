import { friendly } from "../../src/lib/discord-bot/api";
import { MENU } from "../../src/lib/discord-bot/commands";
import { buttonIcon, type IconName } from "../../src/lib/discord-bot/emoji";
import {
  avatarUrl,
  clip,
  COLOR,
  done,
  problem,
  quote,
  tag,
  type Embed,
} from "../../src/lib/discord-bot/format";
import { hasPerm } from "../../src/lib/discord-bot/permissions";
import { privately, type Bot } from "./bot";
import { fetchTarget, rankProblem, timeoutWithCase, warnMember } from "./moderation";
import { REPLY, type Interaction, type Message, type Reply } from "./types";

/**
 * "Report to staff" in a message's right-click menu: members say what's wrong, staff get the
 * message with buttons to act on it. The first staff member to press one settles the report.
 */

const REPORT_TIMEOUT_MS = 3_600_000;
const REASON = "Reported message";

const target = (bot: Bot) =>
  bot.config.moderation.reportChannel ?? bot.config.moderation.logChannel;

const ACTIONS = {
  delete: { label: "Delete", style: 4, icon: "trash" },
  warn: { label: "Delete and warn", style: 4, icon: "warning" },
  timeout: { label: "Delete and time out 1h", style: 4, icon: "timeout" },
  dismiss: { label: "Dismiss", style: 2, icon: "check" },
} as const satisfies Record<string, { label: string; style: number; icon: IconName }>;
type Action = keyof typeof ACTIONS;

export function reportCommand(bot: Bot, name: string, i: Interaction): Reply | null {
  if (name !== MENU.REPORT) return null;
  const m = i.data?.resolved?.messages?.[i.data.target_id ?? ""];
  if (!m) return privately(problem("That message no longer exists."));
  if (!target(bot)) return privately(problem("Reports aren't set up in this server yet."));
  if (m.author.id === bot.invoker(i).id)
    return privately(problem("That's your own message. You can delete it yourself."));
  if (m.author.id === bot.selfId || m.webhook_id)
    return privately(problem("Messages from bots can't be reported."));
  if (bot.store.seen(`report:${m.id}`))
    return privately(done("Someone already reported this message. Staff will look at it."));
  return {
    type: REPLY.MODAL,
    data: {
      custom_id: `report:new:${m.channel_id ?? i.channel_id}:${m.id}`,
      title: "Report to staff",
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: "why",
              label: "What's wrong with it?",
              style: 2,
              max_length: 500,
              required: false,
              placeholder: "Only staff see this.",
            },
          ],
        },
      ],
    },
  };
}

export async function reportModal(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (!id.startsWith("report:new:")) return null;
  const [, , channelId, messageId] = id.split(":");
  const why = i.data?.components?.[0]?.components[0]?.value?.trim() ?? "";
  return bot.later(i, async () => {
    const to = target(bot);
    if (!to) return problem("Reports aren't set up in this server yet.");
    const m = await bot.api<Message>("GET", `/channels/${channelId}/messages/${messageId}`);
    const key = `report:${messageId}`;
    if (bot.store.seen(key))
      return done("Someone already reported this message. Staff will look at it.");
    bot.store.markSeen(key, Date.now());
    const link = `https://discord.com/channels/${bot.config.guildId}/${channelId}/${messageId}`;
    const files = (m.attachments ?? []).length;
    const embed: Embed = {
      title: "Message reported",
      author: { name: tag(m.author), icon_url: avatarUrl(m.author, 64) },
      description: `<@${m.author.id}> in <#${channelId}> ([open it](${link}))\n\n${quote(m.content, 2000)}`,
      color: COLOR.orange,
      fields: [
        { name: "Reported by", value: `<@${bot.invoker(i).id}>`, inline: true },
        ...(files ? [{ name: "Attachments", value: String(files), inline: true }] : []),
        ...(why ? [{ name: "What they said", value: clip(why, 1000) }] : []),
      ],
      timestamp: new Date().toISOString(),
    };
    const sent = await bot.post(to, {
      embeds: [embed],
      components: [
        {
          type: 1,
          components: (Object.keys(ACTIONS) as Action[]).map((a) => ({
            type: 2,
            style: ACTIONS[a].style,
            label: ACTIONS[a].label,
            ...buttonIcon(ACTIONS[a].icon),
            custom_id: `report:${a}:${channelId}:${messageId}:${m.author.id}`,
          })),
        },
      ],
    });
    if (!sent) {
      bot.store.forget(key);
      return problem("The report couldn't be sent. Please tell a staff member directly.");
    }
    bot.say("info", "reports", `${bot.invoker(i).tag} reported a message from ${tag(m.author)}`);
    return done("Thanks. Staff will look at it. The person you reported isn't told.");
  });
}

export async function reportComponent(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (!id.startsWith("report:")) return null;
  const [, name, channelId, messageId, authorId] = id.split(":");
  if (!(name in ACTIONS)) return null;
  const action = name as Action;
  const perms = i.member?.permissions;
  const allowed =
    action === "warn" || action === "timeout"
      ? hasPerm(perms, "MODERATE_MEMBERS") && hasPerm(perms, "MANAGE_MESSAGES")
      : hasPerm(perms, "MANAGE_MESSAGES");
  if (!allowed) return privately(problem("You don't have permission to do that."));

  return bot.later(i, async () => {
    const post = i.message!;
    const claim = `handled:${post.id}`;
    if (bot.store.seen(claim)) return problem("Someone else is handling this report.");
    bot.store.markSeen(claim, Date.now());
    let result = "Dismissed";
    let answer = done("Dismissed the report.");
    try {
      if (action !== "dismiss") {
        const person = action === "delete" ? null : await fetchTarget(bot, authorId);
        // Checked before anything is done, so an action never stops halfway because of it.
        const why =
          person &&
          (rankProblem(bot, i, person) ?? (person.member ? null : "They've left the server."));
        if (why) {
          bot.store.forget(claim);
          return problem(why);
        }
        await bot
          .api("DELETE", `/channels/${channelId}/messages/${messageId}`, undefined, {
            reason: `${bot.invoker(i).tag}: ${REASON}`,
          })
          .catch((error) => {
            // Gone already (its author may have deleted it): the rest still applies.
            if ((error as { code?: number }).code !== 10008) throw error;
          });
        answer = done("Deleted the message.");
        result = "Message deleted";
        if (person && action === "warn") {
          answer = await warnMember(bot, i, person, REASON);
          result = "Message deleted, member warned";
        } else if (person) {
          answer = await timeoutWithCase(bot, i, person, REPORT_TIMEOUT_MS, REASON);
          result = "Message deleted, member timed out for an hour";
        }
      }
    } catch (error) {
      bot.store.forget(claim);
      return problem(friendly(error));
    }
    const [embed] = (post.embeds ?? []) as Embed[];
    await bot
      .api("PATCH", `/channels/${post.channel_id}/messages/${post.id}`, {
        embeds: [
          {
            ...embed,
            color: COLOR.gray,
            fields: [
              ...(embed?.fields ?? []),
              { name: "Handled", value: `${result}, by <@${bot.invoker(i).id}>` },
            ],
          },
        ],
        components: [],
      })
      .catch((error) => bot.report("updating a report", error));
    return answer;
  });
}
