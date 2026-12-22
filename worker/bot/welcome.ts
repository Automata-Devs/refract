import { detail, friendly } from "../../src/lib/discord-bot/api";
import { buttonIcon } from "../../src/lib/discord-bot/emoji";
import {
  avatarUrl,
  COLOR,
  done,
  EPHEMERAL,
  greeting,
  problem,
  tag,
  type MessageData,
} from "../../src/lib/discord-bot/format";
import { isStaffRole } from "../../src/lib/discord-bot/permissions";
import { privately, type Bot } from "./bot";
import { REPLY, type Interaction, type Member, type Reply, type User } from "./types";

/** Welcoming newcomers, and the menu members pick their own roles from. */

const values = (bot: Bot, user: User) => ({
  userId: user.id,
  name: user.global_name ?? user.username,
  server: bot.guild?.name ?? "the server",
  count: bot.guild?.memberCount ?? null,
});

export async function onWelcome(bot: Bot, m: Member & { user: User }) {
  const w = bot.config.welcome;
  // Gone again already, such as kicked by the profile check.
  if (m.user.bot || !bot.guild?.members.has(m.user.id)) return;
  for (const role of w.autoRoles) {
    // Never a role that can moderate, even if it was given those permissions later.
    if (isStaffRole(bot.guild.roles.get(role)?.permissions ?? "0")) continue;
    await bot
      .api("PUT", `/guilds/${bot.config.guildId}/members/${m.user.id}/roles/${role}`, undefined, {
        reason: "Given to everyone who joins",
      })
      .catch((e) => bot.say("warn", "welcome", `Couldn't give a role: ${detail(e)}`));
  }
  const v = values(bot, m.user);
  if (w.channel && w.message)
    await bot.post(w.channel, {
      // Mentions inside an embed don't notify anyone, so the ping goes in the text.
      content: `<@${m.user.id}>`,
      embeds: [
        {
          description: greeting(w.message, v),
          color: COLOR.brand,
          thumbnail: { url: avatarUrl(m.user, 128) },
        },
      ],
      allowed_mentions: { users: [m.user.id] },
    });
  if (w.dm)
    await bot.dm(m.user.id, {
      embeds: [{ description: greeting(w.dm, v), color: COLOR.brand }],
    });
}

export async function onGoodbye(bot: Bot, user: User) {
  const w = bot.config.welcome;
  if (user.bot || !w.channel || !w.goodbye) return;
  await bot.post(w.channel, {
    content: greeting(w.goodbye, values(bot, user)).replaceAll(`<@${user.id}>`, tag(user)),
  });
}

// Role menu

/** Roles members may pick now: still there, and never one that lets them moderate. */
function choices(bot: Bot) {
  return bot.config.roles.roles
    .map((id) => bot.guild?.roles.get(id))
    .filter((r) => !!r && !r.managed && !isStaffRole(r.permissions))
    .map((r) => ({ id: r!.id, name: r!.name }));
}

/** The message with the "Pick roles" button, posted from the admin console. */
export function rolePanel(bot: Bot): MessageData {
  if (!choices(bot).length) throw new Error("Pick at least one role and save first.");
  const r = bot.config.roles;
  return {
    embeds: [{ title: r.title, description: r.text, color: COLOR.brand }],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 1,
            label: "Pick roles",
            ...buttonIcon("add"),
            custom_id: "roles:open",
          },
        ],
      },
    ],
  };
}

export async function roleComponent(bot: Bot, id: string, i: Interaction): Promise<Reply | null> {
  if (id !== "roles:open" && id !== "roles:set") return null;
  const offered = choices(bot);
  if (!offered.length) return privately(problem("There are no roles to pick right now."));
  const me = bot.invoker(i);
  if (id === "roles:open")
    return {
      type: REPLY.MESSAGE,
      data: {
        content: "Pick the roles you want. Take one off the list to lose it.",
        flags: EPHEMERAL,
        components: [
          {
            type: 1,
            components: [
              {
                type: 3,
                custom_id: "roles:set",
                placeholder: "Your roles",
                min_values: 0,
                max_values: offered.length,
                options: offered.map((r) => ({
                  label: r.name.slice(0, 100),
                  value: r.id,
                  default: me.roles.includes(r.id),
                })),
              },
            ],
          },
        ],
      },
    };
  const wanted = new Set(i.data?.values ?? []);
  return bot.later(i, async () => {
    const path = (role: string) => `/guilds/${bot.config.guildId}/members/${me.id}/roles/${role}`;
    const reason = "Picked from the role menu";
    let changed = 0;
    for (const r of offered) {
      const has = me.roles.includes(r.id);
      if (has === wanted.has(r.id)) continue;
      try {
        await bot.api(has ? "DELETE" : "PUT", path(r.id), undefined, { reason });
        changed++;
      } catch (error) {
        return problem(`**${r.name}** couldn't be changed: ${friendly(error)}`);
      }
    }
    const now = offered.filter((r) => wanted.has(r.id)).map((r) => `<@&${r.id}>`);
    if (!changed) return done("Nothing changed.");
    return done(now.length ? `Your roles: ${now.join(", ")}` : "You have none of these roles now.");
  });
}
