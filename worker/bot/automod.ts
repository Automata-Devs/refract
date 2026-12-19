import { readGuard } from "../../src/lib/automod/guard";
import { friendly } from "../../src/lib/discord-bot/api";
import { desiredRules, planRules, type ExistingRule } from "../../src/lib/discord-bot/automod";
import { clip, COLOR, quote, tag } from "../../src/lib/discord-bot/format";
import { hasPerm } from "../../src/lib/discord-bot/permissions";
import type { Bot } from "./bot";
import type { Message } from "./types";

/** Llama Guard categories the AI check acts on, in words members understand. */
const GUARD: Record<string, string> = {
  S1: "violent threats",
  S2: "illegal activity",
  S3: "sexual exploitation",
  S4: "child exploitation",
  S7: "sharing private information",
  S9: "weapons",
  S10: "hate",
  S11: "self-harm",
  S12: "sexual content",
};

/**
 * Brings the server's AutoMod rules in line with the settings. Returns a sentence for the admin
 * console when something didn't work, or null.
 */
export async function syncAutomod(bot: Bot): Promise<string | null> {
  const guildId = bot.config.guildId;
  if (!guildId) return "The bot isn't in a server yet.";
  try {
    const existing = await bot.api<ExistingRule[]>(
      "GET",
      `/guilds/${guildId}/auto-moderation/rules`,
    );
    const plan = planRules(existing, desiredRules(bot.config));
    const reason = "Refract bot settings";
    for (const id of plan.remove)
      await bot.api("DELETE", `/guilds/${guildId}/auto-moderation/rules/${id}`, undefined, {
        reason,
      });
    for (const { id, rule } of plan.update) {
      // The trigger type can't change on an existing rule, so it's left out.
      const patch: Partial<typeof rule> = { ...rule };
      delete patch.trigger_type;
      await bot.api("PATCH", `/guilds/${guildId}/auto-moderation/rules/${id}`, patch, { reason });
    }
    for (const rule of plan.create)
      await bot.api("POST", `/guilds/${guildId}/auto-moderation/rules`, rule, { reason });
    return null;
  } catch (error) {
    console.error("discord automod sync failed", error);
    return `AutoMod rules weren't updated: ${friendly(error)} The bot needs the Manage Server permission.`;
  }
}

/** Staff and exempt roles and channels are never checked. */
function exempt(bot: Bot, m: Message) {
  const a = bot.config.automod;
  if (a.exemptChannels.includes(m.channel_id)) return true;
  const roles = m.member?.roles ?? [];
  if (roles.some((r) => a.exemptRoles.includes(r))) return true;
  const perms = bot.guild!.permissionsOf(roles, m.author.id);
  return hasPerm(perms, "MANAGE_MESSAGES");
}

/**
 * The optional AI check: Llama Guard reads each message (Discord's own AutoMod has already
 * blocked the obvious ones), and the bot removes what it flags and records a case.
 */
export async function onAutomodMessage(bot: Bot, m: Message) {
  const a = bot.config.automod;
  const ai = bot.env.AI;
  const text = m.content?.trim() ?? "";
  if (!a.enabled || !a.ai || !ai || text.length < 4 || exempt(bot, m)) return;
  let categories: string[];
  try {
    const out = await ai.run(
      "@cf/meta/llama-guard-3-8b" as Parameters<Ai["run"]>[0],
      {
        messages: [{ role: "user", content: text.slice(0, 2000) }],
        max_tokens: 32,
      } as never,
    );
    categories = readGuard(out).filter((c) => GUARD[c]);
  } catch (error) {
    console.warn("discord AI check unavailable", error);
    return;
  }
  if (!categories.length) return;
  const why = [...new Set(categories.map((c) => GUARD[c]))].join(", ");
  try {
    await bot.api("DELETE", `/channels/${m.channel_id}/messages/${m.id}`, undefined, {
      reason: `AI auto-mod: ${why}`,
    });
  } catch (error) {
    console.warn("discord AI check couldn't delete", friendly(error));
    return;
  }
  // Not logged as an ordinary delete: the case says what it was.
  bot.store.takeMessages([m.id]);
  await bot.recordCase({
    kind: "automod",
    userId: m.author.id,
    userTag: tag(m.author),
    modId: bot.selfId ?? "0",
    modTag: "Refract AI",
    reason: `Message removed for ${why} in <#${m.channel_id}>:\n${quote(clip(text, 600), 700)}`,
    durationMs: null,
  });
  const alertTo = a.alertChannel ?? bot.config.logs.channel;
  if (alertTo && alertTo !== bot.config.moderation.logChannel)
    await bot.post(alertTo, {
      embeds: [
        {
          title: "AI auto-mod removed a message",
          description: `<@${m.author.id}> in <#${m.channel_id}> · ${why}\n\n${quote(clip(text, 1500))}`,
          color: COLOR.orange,
          timestamp: new Date().toISOString(),
        },
      ],
    });
}
