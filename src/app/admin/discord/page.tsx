import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { SERVER_COMMANDS } from "@/lib/discord-bot/commands";
import { BOT_PERMISSIONS, missingPerms, type PermName } from "@/lib/discord-bot/permissions";
import { env } from "@/lib/env";
import { botDiagnostics, botState } from "@/server/discord-bot";
import { requireAdmin } from "@/server/session";
import { ago, num, PageHeader } from "../ui";
import { Diagnostics } from "./diagnostics";
import { BotSettings } from "./settings";
import { ReconnectButton, ServerChooser } from "./status";

export const metadata: Metadata = { title: "Discord bot" };

/** What the bot needs, in Discord's own words, for the "missing permissions" list. */
const NEEDED: [PermName, string][] = [
  ["BAN_MEMBERS", "Ban Members"],
  ["KICK_MEMBERS", "Kick Members"],
  ["MODERATE_MEMBERS", "Timeout Members"],
  ["MANAGE_MESSAGES", "Manage Messages"],
  ["MANAGE_CHANNELS", "Manage Channels"],
  ["MANAGE_ROLES", "Manage Roles"],
  ["MANAGE_NICKNAMES", "Manage Nicknames (fixes names the AI check flags)"],
  ["MANAGE_GUILD", "Manage Server (for AutoMod)"],
  ["VIEW_CHANNEL", "View Channels"],
  ["SEND_MESSAGES", "Send Messages"],
  ["EMBED_LINKS", "Embed Links"],
  ["ATTACH_FILES", "Attach Files"],
  ["READ_MESSAGE_HISTORY", "Read Message History"],
];

const COMMAND_GROUPS = [
  {
    title: "Moderation",
    names: [
      "ban",
      "unban",
      "kick",
      "timeout",
      "untimeout",
      "warn",
      "warnings",
      "purge",
      "slowmode",
      "lock",
      "unlock",
    ],
  },
  { title: "Tickets", names: ["ticket"] },
  {
    title: "Utility",
    names: ["poll", "remind", "giveaway", "announce", "serverinfo", "userinfo", "avatar"],
  },
  { title: "Leveling", names: ["rank", "leaderboard", "xp"] },
];

export default async function DiscordBotPage() {
  await requireAdmin();
  const [state, diagnostics] = await Promise.all([
    botState().catch(() => null),
    botDiagnostics().catch(() => null),
  ]);
  const clientId = env().DISCORD_CLIENT_ID;
  const invite = clientId
    ? `https://discord.com/oauth2/authorize?client_id=${clientId}&scope=bot+applications.commands&permissions=${BOT_PERMISSIONS}`
    : null;

  if (!state) {
    return (
      <div className="grid gap-6">
        <PageHeader
          title="Discord bot"
          description="Moderation, AutoMod, logs, tickets, utility and leveling for the Refract server."
        />
        <Alert tone="info">
          The bot runs on the deployed site only, so its settings aren&apos;t available here.
        </Alert>
      </div>
    );
  }

  const { status, guild, guilds, config, permissions, stats } = state;
  const missing = permissions ? NEEDED.filter(([p]) => missingPerms(permissions, [p]).length) : [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Discord bot"
        description="Moderation, AutoMod, logs, tickets, utility and leveling for the Refract server."
      >
        {invite ? (
          <a
            href={invite}
            target="_blank"
            rel="noreferrer"
            className={buttonClass({ variant: "glass", size: "sm" })}
          >
            Add to a server
          </a>
        ) : null}
      </PageHeader>

      <Glass as="section" aria-labelledby="bot-status" className="grid gap-4 p-5 sm:p-6">
        <h2 id="bot-status" className="sr-only">
          Status
        </h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="flex items-center gap-2">
            <span
              aria-hidden
              className={`size-2.5 rounded-full ${status.connected ? "bg-emerald-400" : "bg-ink-500"}`}
            />
            {status.connected
              ? `Online as ${status.tag ?? "the bot"}${status.since ? ` since ${ago(new Date(status.since))}` : ""}`
              : (status.stopped ?? status.lastError ?? "Connecting to Discord…")}
          </span>
          {guild ? (
            <span className="text-ink-300">
              In <strong className="text-ink-100">{guild.name}</strong>
              {guild.memberCount !== null ? ` · ${num.format(guild.memberCount)} members` : ""}
            </span>
          ) : null}
          <span className="text-ink-400">
            {num.format(stats.cases)} cases · {num.format(stats.openTickets)} open tickets ·{" "}
            {num.format(stats.messages)} messages kept for logs
          </span>
        </div>

        {status.limited ? (
          <Alert tone="error">
            <p>
              <strong>Logs, the AI check and member events are limited.</strong> In the Discord
              Developer Portal, open the Refract app → Bot, switch on{" "}
              <strong>Server Members Intent</strong> and <strong>Message Content Intent</strong>,
              save, then reconnect.
            </p>
            <div className="mt-2">
              <ReconnectButton label="Reconnect with them on" />
            </div>
          </Alert>
        ) : null}
        {status.stopped ? <ReconnectButton label="Try again" /> : null}

        {!guilds.length && status.connected ? (
          <Alert tone="info">
            The bot isn&apos;t in a server yet.{" "}
            {invite ? (
              <a href={invite} target="_blank" rel="noreferrer" className="underline">
                Add it to the Refract server
              </a>
            ) : (
              "Add it to the Refract server"
            )}
            , then refresh this page.
          </Alert>
        ) : null}
        {guilds.length > 1 ? (
          <div className="grid gap-2 text-sm">
            <p className="text-ink-300">
              The bot is in {guilds.length} servers but only works in one. Pick the Refract server:
            </p>
            <ServerChooser guilds={guilds} current={config.guildId} />
          </div>
        ) : null}
        {missing.length ? (
          <Alert tone="error">
            The bot&apos;s role is missing: {missing.map(([, label]) => label).join(", ")}. Give it
            these in Server Settings → Roles, or{" "}
            {invite ? (
              <a href={invite} target="_blank" rel="noreferrer" className="underline">
                re-add it with the right permissions
              </a>
            ) : (
              "re-add it with the right permissions"
            )}
            . Also keep the Refract role above the roles it should moderate.
          </Alert>
        ) : null}
      </Glass>

      {guild ? (
        <>
          <nav aria-label="Bot sections" className="flex flex-wrap gap-2 text-sm">
            {[
              "Diagnostics",
              "Moderation",
              "AutoMod",
              "Logs",
              "Tickets",
              "Leveling",
              "Commands",
            ].map((s) => (
              <a
                key={s}
                href={`#${s.toLowerCase()}`}
                className="rounded-full border border-white/10 px-3 py-1 text-ink-300 hover:border-white/20 hover:text-ink-100"
              >
                {s}
              </a>
            ))}
          </nav>
          {diagnostics ? (
            <Diagnostics data={diagnostics} expected={SERVER_COMMANDS.length} />
          ) : null}
          <BotSettings config={config} guild={guild} />
          <Glass
            as="section"
            id="commands"
            aria-labelledby="commands-title"
            className="grid scroll-mt-24 gap-4 p-5 sm:p-6"
          >
            <div>
              <h2 id="commands-title" className="font-display text-xl tracking-tight">
                Commands
              </h2>
              <p className="mt-1 text-sm text-ink-400">
                Staff commands only show for members with the matching Discord permission. Change
                who can use what in Server Settings → Integrations → Refract. /profile and /link
                work everywhere.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {COMMAND_GROUPS.map((g) => (
                <div key={g.title}>
                  <h3 className="text-xs font-medium tracking-wider text-ink-400 uppercase">
                    {g.title}
                  </h3>
                  <ul className="mt-2 grid gap-1 text-sm">
                    {g.names.map((n) => {
                      const c = SERVER_COMMANDS.find((x) => x.name === n);
                      return c ? (
                        <li key={n}>
                          <code className="text-ink-100">/{n}</code>{" "}
                          <span className="text-ink-400">{c.description}</span>
                        </li>
                      ) : null;
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </Glass>
        </>
      ) : null}
    </div>
  );
}
