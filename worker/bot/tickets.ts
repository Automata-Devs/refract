import { friendly } from "../../src/lib/discord-bot/api";
import {
  clip,
  COLOR,
  done,
  EPHEMERAL,
  problem,
  tag,
  ticketName,
  transcript,
  type MessageData,
} from "../../src/lib/discord-bot/format";
import { hasPerm, PERM } from "../../src/lib/discord-bot/permissions";
import { stamp } from "../../src/lib/discord-bot/time";
import { privately, readOptions, type Bot } from "./bot";
import { REPLY, type Interaction, type Message, type Reply } from "./types";
import { buttonIcon, icon } from "../../src/lib/discord-bot/emoji";

/** What members and staff may do in a ticket. */
const MEMBER_ALLOW = (
  PERM.VIEW_CHANNEL |
  PERM.SEND_MESSAGES |
  PERM.READ_MESSAGE_HISTORY |
  PERM.ATTACH_FILES |
  PERM.EMBED_LINKS
).toString();
const STAFF_ALLOW = (BigInt(MEMBER_ALLOW) | PERM.MANAGE_MESSAGES).toString();
const BOT_ALLOW = (BigInt(STAFF_ALLOW) | PERM.MANAGE_CHANNELS).toString();

/** How many messages a transcript keeps at most. */
const TRANSCRIPT_LIMIT = 1000;

/** The embed with the "Open a ticket" button, posted from the admin console. */
export function ticketPanel(bot: Bot): MessageData {
  const t = bot.config.tickets;
  return {
    embeds: [{ title: t.panelTitle, description: t.panelText, color: COLOR.brand }],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 1,
            label: "Open a ticket",
            emoji: buttonIcon("rf_ticket"),
            custom_id: "ticket:open",
          },
        ],
      },
    ],
  };
}

const isStaff = (bot: Bot, i: Interaction) =>
  bot.invoker(i).roles.some((r) => bot.config.tickets.staffRoles.includes(r)) ||
  hasPerm(i.member?.permissions, "MANAGE_CHANNELS");

async function openTicket(bot: Bot, i: Interaction, subject: string, details: string) {
  const t = bot.config.tickets;
  const me = bot.invoker(i);
  const guildId = bot.config.guildId!;
  const number = bot.store.nextTicketNumber();
  const channel = await bot.api<{ id: string }>(
    "POST",
    `/guilds/${guildId}/channels`,
    {
      name: ticketName(number, me.user.username),
      type: 0,
      parent_id: t.category,
      topic: clip(`Ticket #${number} for ${me.tag}: ${subject}`, 1024),
      permission_overwrites: [
        { id: guildId, type: 0, deny: PERM.VIEW_CHANNEL.toString(), allow: "0" },
        { id: me.id, type: 1, allow: MEMBER_ALLOW, deny: "0" },
        ...t.staffRoles.map((id) => ({ id, type: 0, allow: STAFF_ALLOW, deny: "0" })),
        ...(bot.selfId ? [{ id: bot.selfId, type: 1, allow: BOT_ALLOW, deny: "0" }] : []),
      ],
    },
    { reason: `Ticket #${number} for ${me.tag}` },
  );
  bot.store.addTicket(channel.id, number, me.id, subject, Date.now());
  await bot.send(channel.id, {
    content: [`<@${me.id}>`, ...t.staffRoles.map((r) => `<@&${r}>`)].join(" "),
    allowed_mentions: { users: [me.id], roles: t.staffRoles },
    embeds: [
      {
        title: `Ticket #${number}: ${clip(subject, 200)}`,
        description: `${details ? `${clip(details, 3000)}\n\n` : ""}Staff will be with you soon. Press **Close** when you're done.`,
        color: COLOR.brand,
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 4,
            label: "Close",
            emoji: buttonIcon("rf_lock"),
            custom_id: "ticket:close",
          },
        ],
      },
    ],
  });
  return done(`Your ticket is open: <#${channel.id}>`);
}

/** Saves a transcript, tells the member, and deletes the channel. */
async function closeTicket(
  bot: Bot,
  channelId: string,
  closedBy: { id: string; tag: string },
  reason: string | null,
) {
  const ticket = bot.store.ticket(channelId);
  if (!ticket) return;
  const messages: Message[] = [];
  let before: string | null = null;
  while (messages.length < TRANSCRIPT_LIMIT) {
    const page: Message[] = await bot.api<Message[]>(
      "GET",
      `/channels/${channelId}/messages?limit=100${before ? `&before=${before}` : ""}`,
    );
    messages.push(...page);
    if (page.length < 100) break;
    before = page[page.length - 1].id;
  }
  const lines = messages.reverse().map((m) => ({
    authorTag: tag(m.author),
    authorId: m.author.id,
    content: m.content || ((m as { embeds?: unknown[] }).embeds?.length ? "(embed)" : ""),
    attachments: (m.attachments ?? []).map((a) => a.url),
    created: Date.parse(m.timestamp),
  }));
  const file = {
    name: `ticket-${String(ticket.number).padStart(4, "0")}.txt`,
    data: transcript(lines, `Ticket #${ticket.number}: ${ticket.subject}`),
  };
  const summary = {
    title: `Ticket #${ticket.number} closed`,
    description: `**${clip(ticket.subject, 200)}**\nOpened by <@${ticket.userId}> ${stamp(ticket.created, "R")} · closed by <@${closedBy.id}>${reason ? `\n**Reason:** ${clip(reason, 500)}` : ""}`,
    color: COLOR.gray,
    footer: { text: `${lines.length} messages` },
    timestamp: new Date().toISOString(),
  };
  const to = bot.config.tickets.transcriptChannel ?? bot.config.logs.channel;
  await bot.post(to, { embeds: [summary] }, [file]);
  await bot.dm(
    ticket.userId,
    {
      embeds: [
        {
          ...summary,
          description: `Your ticket in **${bot.guild?.name}** was closed.${reason ? `\n**Reason:** ${clip(reason, 500)}` : ""}`,
        },
      ],
    },
    [file],
  );
  bot.store.closeTicket(channelId, Date.now());
  await bot.api("DELETE", `/channels/${channelId}`, undefined, {
    reason: `Ticket #${ticket.number} closed by ${closedBy.tag}`,
  });
}

/** A ticket channel deleted by hand counts as closed. */
export async function onTicketChannelDelete(bot: Bot, channelId: string) {
  bot.store.closeTicket(channelId, Date.now());
}

function startClose(bot: Bot, i: Interaction, reason: string | null): Reply {
  const ticket = bot.store.ticket(i.channel_id ?? "");
  if (!ticket) return privately(problem("This isn't an open ticket."));
  const me = bot.invoker(i);
  if (ticket.userId !== me.id && !isStaff(bot, i))
    return privately(problem("Only the member who opened it and staff can close a ticket."));
  bot.ctx.waitUntil(
    closeTicket(bot, ticket.channelId, me, reason).catch((error) =>
      bot.post(ticket.channelId, {
        content: `${icon("rf_warning")} The ticket couldn't be closed: ${friendly(error)}`,
      }),
    ),
  );
  return {
    type: REPLY.MESSAGE,
    data: {
      content: `${icon("rf_lock")} Closing ticket… a transcript is being saved.`,
      allowed_mentions: { parse: [] },
    },
  };
}

export async function ticketCommand(bot: Bot, name: string, i: Interaction): Promise<Reply | null> {
  if (name !== "ticket") return null;
  const o = readOptions(i);
  if (o.sub === "close") return startClose(bot, i, o.string("reason"));
  const ticket = bot.store.ticket(i.channel_id ?? "");
  if (!ticket) return privately(problem("Use this inside a ticket."));
  const me = bot.invoker(i);
  if (ticket.userId !== me.id && !isStaff(bot, i))
    return privately(
      problem("Only the member who opened it and staff can change who's in a ticket."),
    );
  const target = o.user("user");
  if (!target) return privately(problem("Pick someone."));
  if (o.sub === "add") {
    await bot.api("PUT", `/channels/${ticket.channelId}/permissions/${target.id}`, {
      type: 1,
      allow: MEMBER_ALLOW,
      deny: "0",
    });
    return {
      type: REPLY.MESSAGE,
      data: {
        content: `${icon("rf_add")} <@${target.id}> was added to the ticket.`,
        allowed_mentions: { users: [target.id] },
      },
    };
  }
  if (o.sub === "remove") {
    if (target.id === ticket.userId)
      return privately(problem("The member who opened the ticket can't be removed."));
    await bot.api("DELETE", `/channels/${ticket.channelId}/permissions/${target.id}`);
    return {
      type: REPLY.MESSAGE,
      data: {
        content: `${icon("rf_remove")} <@${target.id}> was removed from the ticket.`,
        allowed_mentions: { parse: [] },
      },
    };
  }
  return null;
}

export async function ticketComponent(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (id === "ticket:open") {
    const t = bot.config.tickets;
    if (!t.enabled) return privately(problem("Tickets are switched off right now."));
    const open = bot.store.openTickets(bot.invoker(i).id).filter((c) => bot.guild?.channels.has(c));
    if (open.length >= t.maxOpen)
      return privately(
        problem(`You already have an open ticket: ${open.map((c) => `<#${c}>`).join(", ")}`),
      );
    return {
      type: REPLY.MODAL,
      data: {
        custom_id: "ticket:form",
        title: "Open a ticket",
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: "subject",
                label: "What's it about?",
                style: 1,
                min_length: 3,
                max_length: 100,
                required: true,
              },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: "details",
                label: "Details (optional)",
                style: 2,
                max_length: 2000,
                required: false,
              },
            ],
          },
        ],
      },
    };
  }
  if (id === "ticket:close") {
    if (!bot.store.ticket(i.channel_id ?? ""))
      return privately(problem("This ticket is already closed."));
    return {
      type: REPLY.MESSAGE,
      data: {
        content: "Close this ticket? A transcript is saved and the channel is deleted.",
        flags: EPHEMERAL,
        components: [
          {
            type: 1,
            components: [{ type: 2, style: 4, label: "Close ticket", custom_id: "ticket:confirm" }],
          },
        ],
      },
    };
  }
  if (id === "ticket:confirm") return startClose(bot, i, null);
  return null;
}

export async function ticketModal(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (id !== "ticket:form") return null;
  const field = (name: string) =>
    i.data?.components
      ?.flatMap((r) => r.components)
      .find((c) => c.custom_id === name)
      ?.value?.trim() ?? "";
  const subject = field("subject");
  const details = field("details");
  if (!bot.config.tickets.enabled) return privately(problem("Tickets are switched off right now."));
  return bot.later(i, () => openTicket(bot, i, subject || "Support", details));
}
