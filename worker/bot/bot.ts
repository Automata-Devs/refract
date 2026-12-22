import { discordClient, detail, friendly, type Discord } from "../../src/lib/discord-bot/api";
import { SERVER_COMMANDS } from "../../src/lib/discord-bot/commands";
import {
  readConfig,
  SECTIONS,
  type BotConfig,
  type BotSection,
  type GuildSummary,
} from "../../src/lib/discord-bot/config";
import {
  caseEmbed,
  caseNotice,
  clip,
  EPHEMERAL,
  problem,
  tag,
  type Embed,
  type MessageData,
  type ModCase,
} from "../../src/lib/discord-bot/format";
import type { Upload } from "../../src/lib/discord-bot/api";
import { onAutomodMember, onAutomodMessage, onAutomodMessageUpdate, syncAutomod } from "./automod";
import { GuildCache } from "./guild";
import { onLevelMessage, levelCommand, levelComponent } from "./leveling";
import { logEvent, onLogEvent } from "./logs";
import { helpCommand } from "./help";
import { moderationCommand, tempBanTick, unbanChoices } from "./moderation";
import { reportCommand, reportComponent, reportModal } from "./reports";
import { type ConsoleLevel, Store } from "./store";
import { ticketComponent, ticketCommand, ticketModal, onTicketChannelDelete } from "./tickets";
import {
  reminderTick,
  giveawayChoices,
  giveawayTick,
  utilityCommand,
  utilityComponent,
  utilityModal,
} from "./utility";
import { onGoodbye, onWelcome, roleComponent } from "./welcome";
import {
  INTERACTION,
  REPLY,
  type User,
  type Guild,
  type Interaction,
  type Option,
  type Reply,
} from "./types";
import { emojiPending, loadEmoji, recheckEmoji, syncEmoji } from "./emoji";
import { icon } from "../../src/lib/discord-bot/emoji";

export type BotEnv = { DISCORD_BOT_TOKEN?: string; AI?: Ai };

const hash = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** The options of a command, with a subcommand's options lifted up. */
export function readOptions(i: Interaction) {
  let opts: Option[] = i.data?.options ?? [];
  let sub: string | null = null;
  if (opts[0]?.type === 1) {
    sub = opts[0].name;
    opts = opts[0].options ?? [];
  }
  const get = (name: string) => opts.find((o) => o.name === name)?.value;
  return {
    sub,
    string: (name: string) => {
      const v = get(name);
      return typeof v === "string" && v.trim() ? v.trim() : null;
    },
    number: (name: string) => {
      const v = get(name);
      return typeof v === "number" ? v : null;
    },
    bool: (name: string) => {
      const v = get(name);
      return typeof v === "boolean" ? v : null;
    },
    /** A user option, with their membership when they're in the server. */
    user: (name: string) => {
      const id = get(name);
      if (typeof id !== "string") return null;
      const user = i.data?.resolved?.users?.[id];
      if (!user) return null;
      return { id, user, member: i.data?.resolved?.members?.[id] ?? null };
    },
    channel: (name: string) => {
      const id = get(name);
      return typeof id === "string" ? id : null;
    },
    role: (name: string) => {
      const id = get(name);
      return typeof id === "string" ? id : null;
    },
  };
}

export const reply = (data: MessageData): Reply => ({ type: REPLY.MESSAGE, data });
export const privately = (data: MessageData): Reply => ({
  type: REPLY.MESSAGE,
  data: { ...data, flags: (data.flags ?? 0) | EPHEMERAL },
});

/**
 * The Refract bot for one server. The DiscordGateway Durable Object owns one of these, hands it
 * every gateway event and every interaction, and calls tick() from its 30-second alarm.
 */
export class Bot {
  readonly store: Store;
  readonly api: Discord;
  config: BotConfig = readConfig({});
  guild: GuildCache | null = null;
  guilds = new Map<string, GuildSummary>();
  selfId: string | null = null;
  appId: string | null = null;
  /** The bot's own roles in its server, for its permissions. */
  selfRoles: string[] = [];
  private lastPrune = 0;
  /** Recent problems and event counts, for the admin console (Workers logs miss socket work). */
  problems: { at: number; where: string; message: string }[] = [];
  events: Record<string, number> = {};
  commandsSyncedAt: number | null = null;
  /** Discord's ids of the server commands, so /help can link to them. */
  commandIds: Record<string, string> = {};

  constructor(
    readonly ctx: DurableObjectState,
    readonly env: BotEnv,
  ) {
    this.store = new Store(ctx.storage.sql);
    this.api = discordClient(env.DISCORD_BOT_TOKEN ?? "");
  }

  /** Writes a line to the bot's console in the admin console, and to the Workers logs. */
  say(level: ConsoleLevel, source: string, message: string) {
    (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(
      `discord bot [${source}] ${message}`,
    );
    try {
      this.store.addLine({ at: Date.now(), level, source, message });
    } catch {
      // Storage full or unavailable: the Workers log line above still has it.
    }
  }

  /** Remembers a problem for the admin console's diagnostics, and logs it. */
  report(where: string, error: unknown) {
    const message = detail(error);
    this.say("error", where, message);
    this.problems.unshift({ at: Date.now(), where, message: message.slice(0, 300) });
    this.problems.length = Math.min(this.problems.length, 20);
  }

  async load() {
    this.config = readConfig(await this.ctx.storage.get("config"));
    this.commandIds = (await this.ctx.storage.get<Record<string, string>>("commandIds")) ?? {};
    await loadEmoji(this);
  }

  async saveConfig(next: BotConfig) {
    this.config = readConfig(next);
    await this.ctx.storage.put("config", this.config);
  }

  async saveSection(section: BotSection, value: unknown) {
    const parsed = SECTIONS[section].parse(value);
    await this.saveConfig({ ...this.config, [section]: parsed });
    this.say("info", "settings", `Saved the ${section} settings`);
    // The rules alert into the log channels, so those changes matter to them too.
    if (
      section === "automod" ||
      (this.config.automod.enabled && (section === "logs" || section === "moderation"))
    )
      return syncAutomod(this);
    return null;
  }

  /** Whether an event or interaction is from the bot's own server. */
  ours(guildId: string | undefined | null) {
    return !!guildId && guildId === this.config.guildId;
  }

  get permissions() {
    return this.guild && this.selfId ? this.guild.permissionsOf(this.selfRoles, this.selfId) : null;
  }

  // Sending

  async send(channelId: string, data: MessageData, files?: Upload[]) {
    return this.api<{ id: string; channel_id: string }>(
      "POST",
      `/channels/${channelId}/messages`,
      { allowed_mentions: { parse: [] }, ...data },
      { files },
    );
  }

  /** Posts to a channel, logging failures instead of throwing (logs must never break actions). */
  async post(channelId: string | null, data: MessageData, files?: Upload[]) {
    if (!channelId) return null;
    try {
      return await this.send(channelId, data, files);
    } catch (error) {
      this.report(`posting in <#${channelId}>`, error);
      return null;
    }
  }

  async dm(userId: string, data: MessageData, files?: Upload[]) {
    try {
      const ch = await this.api<{ id: string }>("POST", "/users/@me/channels", {
        recipient_id: userId,
      });
      await this.send(ch.id, data, files);
      return true;
    } catch {
      return false;
    }
  }

  /** Records a moderation case, tells the member if set to, and posts it to the mod log. */
  async recordCase(c: Omit<ModCase, "id" | "created">, notify = true) {
    const saved = this.store.addCase({ ...c, created: Date.now() });
    this.say(
      "info",
      "moderation",
      `Case #${saved.id}: ${c.kind} ${c.userTag} by ${c.modTag}${c.reason ? ` (${c.reason})` : ""}`,
    );
    if (notify && this.config.moderation.dmMembers && c.kind !== "unban")
      await this.dm(c.userId, caseNotice(saved, this.guild?.name ?? "the server"));
    const post = await this.post(this.config.moderation.logChannel, {
      embeds: [caseEmbed(saved)],
    });
    if (post) this.store.setCasePost(saved.id, post.channel_id, post.id);
    return saved;
  }

  async log(kind: "messages" | "members" | "server", embed: Embed, files?: Upload[]) {
    return logEvent(this, kind, embed, files);
  }

  /** Replaces a deferred "thinking…" reply. */
  async editReply(i: Interaction, data: MessageData) {
    await this.api(
      "PATCH",
      `/webhooks/${i.application_id}/${i.token}/messages/@original`,
      { allowed_mentions: { parse: [] }, ...data },
      { noAuth: true },
    );
  }

  /**
   * Answers "thinking…" now and the result once `work` is done, for anything that may take more
   * than a moment (Discord wants a first answer within 3 seconds).
   */
  later(i: Interaction, work: () => Promise<MessageData>, ephemeral = true): Reply {
    const run = async () => {
      let data: MessageData;
      try {
        data = await work();
      } catch (error) {
        this.report(`/${i.data?.name ?? i.data?.custom_id ?? "action"}`, error);
        data = problem(friendly(error));
      }
      await this.editReply(i, data).catch((e) =>
        this.say("error", "commands", `Couldn't finish a reply: ${detail(e)}`),
      );
    };
    this.ctx.waitUntil(run());
    return { type: REPLY.DEFERRED, data: ephemeral ? { flags: EPHEMERAL } : {} };
  }

  // Gateway events

  async onReady(userId: string, appId: string) {
    this.selfId = userId;
    this.appId = appId;
    // The emoji are brought up to date by the next run of the timer (tick), never twice at once.
    await recheckEmoji(this);
  }

  async onDispatch(t: string, d: unknown) {
    this.events[t] = (this.events[t] ?? 0) + 1;
    switch (t) {
      case "GUILD_CREATE":
        return this.onGuild(d as Guild);
      case "GUILD_UPDATE": {
        const g = d as Guild;
        this.guilds.set(g.id, { id: g.id, name: g.name, icon: g.icon });
        if (this.guild?.id === g.id) this.guild.update(g);
        return;
      }
      case "GUILD_DELETE": {
        const g = d as { id: string; unavailable?: boolean };
        if (g.unavailable) return;
        this.guilds.delete(g.id);
        if (this.guild?.id === g.id) this.guild = null;
        return;
      }
    }
    const guildId = (d as { guild_id?: string })?.guild_id;
    if (!this.ours(guildId) || !this.guild) return;
    switch (t) {
      case "MESSAGE_CREATE": {
        const m = d as import("./types").Message;
        if (m.author.bot || m.webhook_id) return;
        await onLogEvent(this, t, d);
        await Promise.all([onLevelMessage(this, m), onAutomodMessage(this, m)]);
        return;
      }
      case "CHANNEL_DELETE":
        await onTicketChannelDelete(this, (d as { id: string }).id);
        break;
      case "MESSAGE_UPDATE":
        await onLogEvent(this, t, d);
        await onAutomodMessageUpdate(this, d as Parameters<typeof onAutomodMessageUpdate>[1]);
        return;
      case "GUILD_MEMBER_ADD":
      case "GUILD_MEMBER_UPDATE": {
        const m = d as Parameters<typeof onAutomodMember>[1];
        if (m.user.id === this.selfId) this.selfRoles = m.roles;
        // Logged first, so the join or change shows before any alert about it.
        await onLogEvent(this, t, d);
        await onAutomodMember(this, m, t === "GUILD_MEMBER_ADD");
        // After the check, so someone it kicks isn't welcomed.
        if (t === "GUILD_MEMBER_ADD") await onWelcome(this, m);
        return;
      }
      case "GUILD_MEMBER_REMOVE":
        await onLogEvent(this, t, d);
        await onGoodbye(this, (d as { user: User }).user);
        return;
      case "GUILD_BAN_REMOVE":
        this.store.clearTempBan((d as { user: User }).user.id);
        break;
    }
    await onLogEvent(this, t, d);
  }

  private async onGuild(g: Guild) {
    if (g.unavailable) return;
    this.guilds.set(g.id, { id: g.id, name: g.name, icon: g.icon });
    // The bot is for one server: the first one it's in, unless another was chosen.
    if (!this.config.guildId) await this.saveConfig({ ...this.config, guildId: g.id });
    if (g.id !== this.config.guildId) return;
    this.guild = new GuildCache(g);
    this.say("info", "gateway", `Connected to the server ${g.name}`);
    const self = g.members?.find((m) => m.user?.id === this.selfId);
    if (self) this.selfRoles = self.roles;
    else if (this.selfId) {
      try {
        const m = await this.api<{ roles: string[] }>(
          "GET",
          `/guilds/${g.id}/members/${this.selfId}`,
        );
        this.selfRoles = m.roles;
      } catch {
        // Permissions show as unknown in the admin console.
      }
    }
    await this.syncServerCommands();
  }

  /** Registers the server commands in the bot's server when they changed. */
  async syncServerCommands(force = false) {
    const guildId = this.config.guildId;
    if (!guildId || !this.appId) return "The bot isn't connected to a server yet.";
    const body = JSON.stringify(SERVER_COMMANDS);
    // "ids": registered since the bot started keeping the commands' ids.
    const version = await hash(`ids:${this.appId}:${guildId}:${body}`);
    if (!force && (await this.ctx.storage.get("serverCommands")) === version) return null;
    try {
      const saved = await this.api<{ id: string; name: string }[]>(
        "PUT",
        `/applications/${this.appId}/guilds/${guildId}/commands`,
        SERVER_COMMANDS,
      );
      this.commandIds = Object.fromEntries((saved ?? []).map((c) => [c.name, c.id]));
      await this.ctx.storage.put("commandIds", this.commandIds);
      await this.ctx.storage.put("serverCommands", version);
      this.commandsSyncedAt = Date.now();
      this.say("info", "commands", `Server commands registered in ${guildId}`);
      return null;
    } catch (error) {
      this.report("registering server commands", error);
      return friendly(error);
    }
  }

  /** What the admin console's diagnostics show, with the commands Discord actually has. */
  async diagnostics() {
    let commands: string[] | null = null;
    let commandsError: string | null = null;
    if (this.appId && this.config.guildId) {
      try {
        commands = (
          await this.api<{ name: string }[]>(
            "GET",
            `/applications/${this.appId}/guilds/${this.config.guildId}/commands`,
          )
        ).map((c) => c.name);
      } catch (error) {
        commandsError = friendly(error);
      }
    }
    return {
      events: this.events,
      problems: this.problems,
      commands,
      commandsError,
      commandsSyncedAt: this.commandsSyncedAt,
    };
  }

  /** Posts a test message in each configured channel, and says which failed and why. */
  async testChannels() {
    const c = this.config;
    const channels = [
      ["Mod log", c.moderation.logChannel],
      ["Server log", c.logs.channel],
      ["AutoMod alerts", c.automod.alertChannel],
      ["Ticket transcripts", c.tickets.transcriptChannel],
      ["Reports", c.moderation.reportChannel],
      ["Welcome", c.welcome.channel],
      ["Level-ups", c.leveling.announce === "channel" ? c.leveling.channel : null],
    ].filter((x): x is [string, string] => !!x[1]);
    const out: { name: string; ok: boolean; error: string | null }[] = [];
    for (const [name, id] of channels) {
      try {
        await this.send(id, {
          content: `${icon("check")} Refract test: ${name.toLowerCase()} messages arrive here.`,
        });
        out.push({ name, ok: true, error: null });
      } catch (error) {
        out.push({ name, ok: false, error: friendly(error) });
      }
    }
    return out;
  }

  /** Moves the bot to another of its servers: commands go with it. */
  async chooseGuild(guildId: string) {
    if (!this.guilds.has(guildId)) throw new Error("The bot isn't in that server.");
    const old = this.config.guildId;
    if (old === guildId) return;
    if (old && this.appId)
      await this.api("PUT", `/applications/${this.appId}/guilds/${old}/commands`, []).catch(
        () => undefined,
      );
    await this.saveConfig({ ...this.config, guildId });
    this.guild = null;
    // The full server arrives with the next login; ask for it now by reconnecting.
    await this.ctx.storage.delete("serverCommands");
  }

  // Interactions

  async interaction(i: Interaction): Promise<Reply> {
    if (!this.ours(i.guild_id))
      return privately({
        content: "This bot only works in the Refract server.",
        allowed_mentions: { parse: [] },
      });
    if (!this.guild)
      return privately(problem("The bot is still starting up. Try again in a few seconds."));
    try {
      if (i.type === INTERACTION.AUTOCOMPLETE) return this.suggest(i);
      if (i.type === INTERACTION.COMMAND) {
        const name = i.data?.name ?? "";
        this.say("info", "commands", `/${name} used by ${this.invoker(i).tag}`);
        return (
          (await moderationCommand(this, name, i)) ??
          (await ticketCommand(this, name, i)) ??
          (await utilityCommand(this, name, i)) ??
          (await levelCommand(this, name, i)) ??
          reportCommand(this, name, i) ??
          helpCommand(this, name, i) ??
          privately(problem("That command isn't available any more."))
        );
      }
      const id = i.data?.custom_id ?? "";
      if (i.type === INTERACTION.COMPONENT)
        return (
          (await ticketComponent(this, id, i)) ??
          (await utilityComponent(this, id, i)) ??
          (await reportComponent(this, id, i)) ??
          (await roleComponent(this, id, i)) ??
          levelComponent(this, id) ??
          privately(problem("That button no longer works."))
        );
      if (i.type === INTERACTION.MODAL)
        return (
          (await ticketModal(this, id, i)) ??
          (await utilityModal(this, id, i)) ??
          (await reportModal(this, id, i)) ??
          privately(problem("That form no longer works."))
        );
      return privately(problem("Nothing to do here."));
    } catch (error) {
      this.report(`/${i.data?.name ?? i.data?.custom_id ?? "interaction"}`, error);
      return privately(problem(friendly(error)));
    }
  }

  /** Choices for the option someone is typing. */
  private suggest(i: Interaction): Reply {
    const options = i.data?.options?.flatMap((o) => [o, ...(o.options ?? [])]) ?? [];
    const typed = String(options.find((o) => o.focused)?.value ?? "").trim();
    const found =
      i.data?.name === "unban"
        ? unbanChoices(this, typed)
        : i.data?.name === "giveaway"
          ? giveawayChoices(this, i.data.options?.[0]?.name === "reroll", typed)
          : [];
    return {
      type: REPLY.AUTOCOMPLETE,
      data: { choices: found.slice(0, 25).map((c) => ({ ...c, name: clip(c.name, 100) })) },
    };
  }

  /** The person behind an interaction. */
  invoker(i: Interaction) {
    const user = i.member?.user ?? i.user!;
    return { id: user.id, tag: tag(user), user, roles: i.member?.roles ?? [] };
  }

  // Timers

  async tick(now = Date.now()) {
    if (now - this.lastPrune > 3_600_000) this.store.pruneLines(now);
    // A big clean-up of the application's emoji goes on in steps, one per run.
    if (this.appId && (await emojiPending(this))) await syncEmoji(this);
    if (!this.config.guildId) return;
    await Promise.all([
      reminderTick(this, now),
      giveawayTick(this, now),
      tempBanTick(this, now),
    ]).catch((e) => this.report("timers", e));
    if (now - this.lastPrune > 3_600_000) {
      this.lastPrune = now;
      this.store.pruneMessages(now);
      this.store.pruneSeen(now);
    }
  }
}
