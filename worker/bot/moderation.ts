import { friendly } from "../../src/lib/discord-bot/api";
import {
  caseLine,
  caseNotice,
  COLOR,
  caseIcon,
  done,
  say,
  problem,
  tag,
  type CaseKind,
  type MessageData,
} from "../../src/lib/discord-bot/format";
import { outranks, PERM } from "../../src/lib/discord-bot/permissions";
import { formatDuration, parseDuration } from "../../src/lib/discord-bot/time";
import { privately, readOptions, type Bot } from "./bot";
import type { Interaction, Member, Overwrite, Reply, User } from "./types";
import { icon } from "../../src/lib/discord-bot/emoji";

const MAX_TIMEOUT_MS = 28 * 86_400_000;
const LOCK_BITS = PERM.SEND_MESSAGES | PERM.SEND_MESSAGES_IN_THREADS | PERM.CREATE_PUBLIC_THREADS;

type Target = { id: string; user: User; member: Member | null };

/**
 * Who may act on the target: the moderator must outrank them, and so must the bot (Discord would
 * refuse otherwise, with a less helpful error). Null when it's fine.
 */
function rankProblem(bot: Bot, i: Interaction, target: Target): string | null {
  const g = bot.guild!;
  const me = bot.invoker(i);
  if (target.id === me.id) return "You can't do that to yourself.";
  if (target.id === bot.selfId) return "The bot can't do that to itself.";
  if (target.id === g.ownerId) return "Nobody can do that to the server owner.";
  if (!target.member) return null;
  const positions = g.positions;
  if (!outranks(me, { id: target.id, roles: target.member.roles }, g.ownerId, positions))
    return `Your highest role needs to be above ${tag(target.user)}'s.`;
  if (
    bot.selfId &&
    !outranks(
      { id: bot.selfId, roles: bot.selfRoles },
      { id: target.id, roles: target.member.roles },
      g.ownerId,
      positions,
    )
  )
    return `The Refract role needs to be above ${tag(target.user)}'s highest role. Move it up in Server Settings → Roles.`;
  return null;
}

async function act(
  bot: Bot,
  i: Interaction,
  kind: CaseKind,
  target: Target,
  reason: string | null,
  run: () => Promise<unknown>,
  opts: { durationMs?: number | null; notifyFirst?: boolean } = {},
): Promise<MessageData> {
  const me = bot.invoker(i);
  const base = {
    kind,
    userId: target.id,
    userTag: tag(target.user),
    modId: me.id,
    modTag: me.tag,
    reason,
    durationMs: opts.durationMs ?? null,
  };
  await run();
  // Kicked and banned members were told before they left (see noticeBeforeLeaving).
  const saved = await bot.recordCase(base, !opts.notifyFirst);
  return say(`${caseIcon(kind)} **${tag(target.user)}**: ${kindPast(kind)} (case #${saved.id}).`);
}

const kindPast = (kind: CaseKind) =>
  ({
    ban: "banned",
    unban: "unbanned",
    kick: "kicked",
    timeout: "timed out",
    untimeout: "timeout ended",
    warn: "warned",
    automod: "flagged",
  })[kind];

const audit = (bot: Bot, i: Interaction, reason: string | null) =>
  `${bot.invoker(i).tag}: ${reason ?? "No reason given"}`;

/** Tells a member before they're removed, while the bot can still reach them. */
async function noticeBeforeLeaving(
  bot: Bot,
  kind: CaseKind,
  target: Target,
  reason: string | null,
) {
  if (!bot.config.moderation.dmMembers) return;
  await bot.dm(
    target.id,
    caseNotice(
      {
        id: 0,
        kind,
        userId: target.id,
        userTag: tag(target.user),
        modId: "",
        modTag: "",
        reason,
        durationMs: null,
        created: Date.now(),
      },
      bot.guild?.name ?? "the server",
    ),
  );
}

export async function timeoutMember(bot: Bot, userId: string, ms: number, reason: string) {
  await bot.api(
    "PATCH",
    `/guilds/${bot.config.guildId}/members/${userId}`,
    { communication_disabled_until: new Date(Date.now() + ms).toISOString() },
    { reason },
  );
}

/** Times a member out automatically when their warnings reach the limit. */
async function escalate(bot: Bot, target: Target) {
  const { warnLimit, warnTimeoutMinutes } = bot.config.moderation;
  if (!warnLimit || !target.member) return null;
  const count = bot.store.activeWarnings(target.id);
  if (count < warnLimit) return null;
  const ms = warnTimeoutMinutes * 60_000;
  const reason = `Reached ${count} warnings`;
  try {
    await timeoutMember(bot, target.id, ms, reason);
    await bot.recordCase({
      kind: "timeout",
      userId: target.id,
      userTag: tag(target.user),
      modId: bot.selfId ?? "0",
      modTag: "Refract (automatic)",
      reason,
      durationMs: ms,
    });
    return `They reached ${count} warnings, so they're timed out for ${formatDuration(ms)}.`;
  } catch (error) {
    return `They reached ${count} warnings, but the automatic timeout failed: ${friendly(error)}`;
  }
}

function overwriteFor(bot: Bot, channelId: string, id: string): Overwrite {
  const existing = bot.guild?.channels
    .get(channelId)
    ?.permission_overwrites?.find((o) => o.id === id);
  return existing ?? { id, type: 0, allow: "0", deny: "0" };
}

async function setLock(bot: Bot, i: Interaction, lock: boolean): Promise<MessageData> {
  const o = readOptions(i);
  const channelId = o.channel("channel") ?? i.channel_id!;
  const reason = o.string("reason");
  const everyone = bot.config.guildId!;
  const current = overwriteFor(bot, channelId, everyone);
  const deny = lock ? BigInt(current.deny) | LOCK_BITS : BigInt(current.deny) & ~LOCK_BITS;
  await bot.api(
    "PUT",
    `/channels/${channelId}/permissions/${everyone}`,
    { type: 0, allow: current.allow, deny: deny.toString() },
    { reason: audit(bot, i, reason) },
  );
  await bot.post(channelId, {
    embeds: [
      {
        description: lock
          ? `${icon("rf_lock")} **This channel is locked.**${reason ? `\n${reason}` : ""}`
          : `${icon("rf_unlock")} **This channel is unlocked.**`,
        color: lock ? COLOR.orange : COLOR.green,
      },
    ],
  });
  await bot.post(bot.config.moderation.logChannel, {
    embeds: [
      {
        title: lock ? "Channel locked" : "Channel unlocked",
        description: `<#${channelId}> by <@${bot.invoker(i).id}>${reason ? `\n**Reason:** ${reason}` : ""}`,
        color: lock ? COLOR.orange : COLOR.green,
        timestamp: new Date().toISOString(),
      },
    ],
  });
  return done(`<#${channelId}> is ${lock ? "locked" : "unlocked"}.`);
}

async function purge(bot: Bot, i: Interaction): Promise<MessageData> {
  const o = readOptions(i);
  const amount = o.number("amount") ?? 10;
  const from = o.user("user");
  const contains = o.string("contains")?.toLowerCase() ?? null;
  const channelId = i.channel_id!;
  const recent = await bot.api<
    { id: string; author: { id: string }; content: string; timestamp: string; pinned?: boolean }[]
  >("GET", `/channels/${channelId}/messages?limit=${amount}`);
  // Discord only bulk-deletes messages under 14 days old; leave a margin.
  const cutoff = Date.now() - 13.9 * 86_400_000;
  const picked = recent.filter(
    (m) =>
      !m.pinned &&
      Date.parse(m.timestamp) > cutoff &&
      (!from || m.author.id === from.id) &&
      (!contains || m.content.toLowerCase().includes(contains)),
  );
  if (!picked.length)
    return problem("No messages matched (pinned and 14-day-old ones are skipped).");
  const reason = audit(bot, i, `/purge ${amount}`);
  if (picked.length === 1)
    await bot.api("DELETE", `/channels/${channelId}/messages/${picked[0].id}`, undefined, {
      reason,
    });
  else
    await bot.api(
      "POST",
      `/channels/${channelId}/messages/bulk-delete`,
      { messages: picked.map((m) => m.id) },
      { reason },
    );
  await bot.post(bot.config.moderation.logChannel, {
    embeds: [
      {
        title: "Messages purged",
        description: `${picked.length} message${picked.length === 1 ? "" : "s"} in <#${channelId}> by <@${bot.invoker(i).id}>${from ? ` (from <@${from.id}>)` : ""}${contains ? ` containing “${contains}”` : ""}`,
        color: COLOR.orange,
        timestamp: new Date().toISOString(),
      },
    ],
  });
  return say(
    `${icon("rf_trash")} Deleted ${picked.length} message${picked.length === 1 ? "" : "s"}.`,
  );
}

/** /ban, /kick, /timeout and the rest. Null for commands that aren't moderation. */
export async function moderationCommand(
  bot: Bot,
  name: string,
  i: Interaction,
): Promise<Reply | null> {
  const o = readOptions(i);
  const guildId = bot.config.guildId!;
  const reason = o.string("reason");
  const target = o.user("user");
  const need = (t: Target | null): t is Target => !!t;

  switch (name) {
    case "ban": {
      if (!need(target)) return privately(problem("Pick someone to ban."));
      const why = rankProblem(bot, i, target);
      if (why) return privately(problem(why));
      const seconds = o.number("delete_messages") ?? 0;
      return bot.later(i, async () => {
        if (target.member) await noticeBeforeLeaving(bot, "ban", target, reason);
        return act(
          bot,
          i,
          "ban",
          target,
          reason,
          () =>
            bot.api(
              "PUT",
              `/guilds/${guildId}/bans/${target.id}`,
              { delete_message_seconds: seconds },
              { reason: audit(bot, i, reason) },
            ),
          { notifyFirst: true },
        );
      });
    }
    case "unban": {
      const id = o.string("user_id")?.replace(/[<@!>]/g, "") ?? "";
      if (!/^\d{15,22}$/.test(id)) return privately(problem("That isn't a Discord user ID."));
      return bot.later(i, async () => {
        const user = await bot.api<User>("GET", `/users/${id}`);
        return act(bot, i, "unban", { id, user, member: null }, reason, () =>
          bot.api("DELETE", `/guilds/${guildId}/bans/${id}`, undefined, {
            reason: audit(bot, i, reason),
          }),
        );
      });
    }
    case "kick": {
      if (!need(target)) return privately(problem("Pick someone to kick."));
      if (!target.member) return privately(problem("They aren't in the server."));
      const why = rankProblem(bot, i, target);
      if (why) return privately(problem(why));
      return bot.later(i, async () => {
        await noticeBeforeLeaving(bot, "kick", target, reason);
        return act(
          bot,
          i,
          "kick",
          target,
          reason,
          () =>
            bot.api("DELETE", `/guilds/${guildId}/members/${target.id}`, undefined, {
              reason: audit(bot, i, reason),
            }),
          { notifyFirst: true },
        );
      });
    }
    case "timeout": {
      if (!need(target)) return privately(problem("Pick someone to time out."));
      if (!target.member) return privately(problem("They aren't in the server."));
      const ms = parseDuration(o.string("duration") ?? "");
      if (!ms || ms < 5_000) return privately(problem("Give a duration like `10m`, `2h` or `1d`."));
      if (ms > MAX_TIMEOUT_MS)
        return privately(problem("Discord allows timeouts of up to 28 days."));
      const why = rankProblem(bot, i, target);
      if (why) return privately(problem(why));
      return bot.later(i, () =>
        act(
          bot,
          i,
          "timeout",
          target,
          reason,
          () => timeoutMember(bot, target.id, ms, audit(bot, i, reason)),
          { durationMs: ms },
        ),
      );
    }
    case "untimeout": {
      if (!need(target)) return privately(problem("Pick someone."));
      if (!target.member) return privately(problem("They aren't in the server."));
      const until = target.member.communication_disabled_until;
      if (!until || Date.parse(until) < Date.now())
        return privately(problem(`${tag(target.user)} isn't timed out.`));
      const why = rankProblem(bot, i, target);
      if (why) return privately(problem(why));
      return bot.later(i, () =>
        act(bot, i, "untimeout", target, reason, () =>
          bot.api(
            "PATCH",
            `/guilds/${guildId}/members/${target.id}`,
            { communication_disabled_until: null },
            { reason: audit(bot, i, reason) },
          ),
        ),
      );
    }
    case "warn": {
      if (!need(target)) return privately(problem("Pick someone to warn."));
      if (target.user.bot) return privately(problem("Bots can't be warned."));
      const why = rankProblem(bot, i, target);
      if (why) return privately(problem(why));
      return bot.later(i, async () => {
        const result = await act(bot, i, "warn", target, reason, async () => undefined);
        const count = bot.store.activeWarnings(target.id);
        const extra = await escalate(bot, target);
        return {
          ...result,
          content: `${result.content} They now have ${count} active warning${count === 1 ? "" : "s"}.${extra ? `\n${extra}` : ""}`,
        };
      });
    }
    case "warnings": {
      if (o.sub === "list") {
        if (!need(target)) return privately(problem("Pick someone."));
        const cases = bot.store.casesFor(target.id);
        const active = bot.store.activeWarnings(target.id);
        return privately({
          embeds: [
            {
              title: `${tag(target.user)}'s history`,
              description: cases.length
                ? cases.map(caseLine).join("\n\n").slice(0, 4000)
                : `No moderation history. ${icon("rf_party")}`,
              color: COLOR.brand,
              footer: {
                text: `${active} active warning${active === 1 ? "" : "s"} · ID ${target.id}`,
              },
            },
          ],
          allowed_mentions: { parse: [] },
        });
      }
      if (o.sub === "remove") {
        const id = o.number("case") ?? 0;
        const removed = bot.store.removeWarning(id);
        if (!removed) return privately(problem(`Case #${id} isn't an active warning.`));
        await bot.post(bot.config.moderation.logChannel, {
          embeds: [
            {
              title: `Warning removed · case #${id}`,
              description: `<@${removed.userId}>'s warning removed by <@${bot.invoker(i).id}>`,
              color: COLOR.green,
              timestamp: new Date().toISOString(),
            },
          ],
        });
        return privately(done(`Removed warning #${id} from <@${removed.userId}>.`));
      }
      if (o.sub === "clear") {
        if (!need(target)) return privately(problem("Pick someone."));
        const n = bot.store.clearWarnings(target.id);
        if (n)
          await bot.post(bot.config.moderation.logChannel, {
            embeds: [
              {
                title: "Warnings cleared",
                description: `${n} of <@${target.id}>'s warnings removed by <@${bot.invoker(i).id}>`,
                color: COLOR.green,
                timestamp: new Date().toISOString(),
              },
            ],
          });
        return privately(
          n
            ? done(`Removed ${n} warning${n === 1 ? "" : "s"}.`)
            : problem("They have no active warnings."),
        );
      }
      return null;
    }
    case "purge":
      return bot.later(i, () => purge(bot, i));
    case "slowmode": {
      const input = o.string("delay") ?? "";
      const channelId = o.channel("channel") ?? i.channel_id!;
      const off = /^(off|0|none)$/i.test(input);
      const ms = off ? 0 : parseDuration(/^\d+$/.test(input) ? `${input}s` : input);
      if (ms === null) return privately(problem("Give a delay like `5s`, `1m` or `off`."));
      const seconds = Math.round(ms / 1000);
      if (seconds > 21_600)
        return privately(problem("Discord allows a slowmode of up to 6 hours."));
      await bot.api(
        "PATCH",
        `/channels/${channelId}`,
        { rate_limit_per_user: seconds },
        { reason: audit(bot, i, `/slowmode ${input}`) },
      );
      return privately(
        done(
          seconds
            ? `Slowmode in <#${channelId}>: one message every ${formatDuration(seconds * 1000)}.`
            : `Slowmode is off in <#${channelId}>.`,
        ),
      );
    }
    case "lock":
      return bot.later(i, () => setLock(bot, i, true));
    case "unlock":
      return bot.later(i, () => setLock(bot, i, false));
    default:
      return null;
  }
}
