import { commandGroups, MENU } from "../../src/lib/discord-bot/commands";
import { COLOR } from "../../src/lib/discord-bot/format";
import { hasPerm } from "../../src/lib/discord-bot/permissions";
import { privately, type Bot } from "./bot";
import type { Interaction, Reply } from "./types";

/** /help: the commands this member can use, clickable where Discord allows it. */
export function helpCommand(bot: Bot, name: string, i: Interaction): Reply | null {
  if (name !== "help") return null;
  const perms = i.member?.permissions ?? null;
  const mention = (c: { name: string; hasSubcommands: boolean }) => {
    const id = bot.commandIds[c.name];
    return id && !c.hasSubcommands ? `</${c.name}:${id}>` : `\`/${c.name}\``;
  };
  const menus = [
    bot.config.moderation.reportChannel || bot.config.moderation.logChannel
      ? `**${MENU.REPORT}**: on a message, tells staff about it`
      : null,
    hasPerm(perms, "MODERATE_MEMBERS")
      ? `**${MENU.HISTORY}**: on a member, shows their warnings and cases`
      : null,
  ].filter((x) => x !== null);
  return privately({
    embeds: [
      {
        title: "What I can do",
        color: COLOR.brand,
        fields: [
          {
            name: "Refract",
            value:
              "`/profile`: Show someone's Refract page\n`/link`: Link your Discord account to Refract",
          },
          ...commandGroups(perms).map((g) => ({
            name: g.title,
            value: g.commands
              .map((c) => `${mention(c)}: ${c.description}`)
              .join("\n")
              .slice(0, 1024),
          })),
          ...(menus.length ? [{ name: "Right-click, then Apps", value: menus.join("\n") }] : []),
        ],
      },
    ],
    allowed_mentions: { parse: [] },
  });
}
