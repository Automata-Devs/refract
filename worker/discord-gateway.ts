import { DurableObject } from "cloudflare:workers";
import { COMMANDS } from "../src/lib/discord";
import type { BotSection, BotState, BotStatus } from "../src/lib/discord-bot/config";
import { detail, DiscordError, friendly } from "../src/lib/discord-bot/api";
import type { MessageData } from "../src/lib/discord-bot/format";
import {
  afterClose,
  connectUrl,
  FULL_INTENTS,
  heartbeat,
  LIMITED_INTENTS,
  NO_SESSION,
  onPayload,
  type Payload,
  type Session,
} from "../src/lib/discord-gateway";
import { relay, type Back } from "../src/lib/gateway-relay";
import { Bot, type BotEnv } from "./bot/bot";
import { syncAutomod } from "./bot/automod";
import { ticketPanel } from "./bot/tickets";
import { rolePanel } from "./bot/welcome";
import type { Interaction, Reply } from "./bot/types";

type Env = BotEnv;

/** What the admin console shows. */
export type GatewayStatus = BotStatus;

/** How often the alarm checks the connection, runs reminders and ends giveaways. */
const WATCHDOG_MS = 30_000;

const hash = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/**
 * One instance ("main") is the Refract bot: it stays connected to Discord's gateway around the
 * clock, so the bot is online, receives the server's events (worker/bot), keeps its slash commands
 * registered, and answers the server's interactions, which the site's endpoint hands over by RPC
 * (src/app/api/discord/interactions). /profile and /link are answered by the site itself.
 *
 * An outgoing WebSocket can't hibernate, so this object stays in memory the whole time. If it's
 * restarted (a deploy, a move), the alarm brings it back and it logs in again.
 */
export class DiscordGateway extends DurableObject<Env> {
  private ws: WebSocket | null = null;
  private session: Session = NO_SESSION;
  private beat: ReturnType<typeof setInterval> | null = null;
  private acked = true;
  private connecting = false;
  private bot: Bot;
  private status: Pick<GatewayStatus, "connected" | "tag" | "since" | "lastError"> = {
    connected: false,
    tag: null,
    since: null,
    lastError: null,
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.bot = new Bot(ctx, env);
    // A new instance always logs in fresh (no saved session): resuming wouldn't resend the
    // server's details, which the bot keeps only in memory. Within an instance, drops resume.
    ctx.blockConcurrencyWhile(async () => {
      await this.bot.load();
      await ctx.storage.delete("session"); // Saved by earlier versions.
    });
  }

  /** Called by the cron trigger and the admin console: connect if we aren't. */
  async ensure(): Promise<GatewayStatus> {
    await this.connectIfNeeded();
    return this.getStatus();
  }

  async getStatus(): Promise<GatewayStatus> {
    return {
      ...this.status,
      configured: !!this.env.DISCORD_BOT_TOKEN,
      stopped: await this.flag("stopped"),
      limited: (await this.flag("limited")) !== null,
    };
  }

  /** Everything the admin console's bot page shows. */
  async state(): Promise<
    BotState & { stats: { cases: number; openTickets: number; messages: number } }
  > {
    await this.connectIfNeeded();
    return {
      status: await this.getStatus(),
      config: this.bot.config,
      guilds: [...this.bot.guilds.values()],
      guild: this.bot.guild?.details() ?? null,
      permissions: this.bot.permissions,
      stats: {
        cases: this.bot.store.caseCount(),
        openTickets: this.bot.store.openTicketCount(),
        messages: this.bot.store.messageCount(),
      },
    };
  }

  /** Saves one settings section. Returns a warning when Discord didn't take part of it. */
  async saveSection(section: BotSection, value: unknown): Promise<string | null> {
    return this.bot.saveSection(section, value);
  }

  async chooseGuild(guildId: string) {
    await this.bot.chooseGuild(guildId);
    // Log in again so the chosen server's full details arrive.
    if (this.ws) this.drop(this.ws, "fresh", 4000);
  }

  async postTicketPanel(channelId: string): Promise<string | null> {
    try {
      await this.bot.send(channelId, ticketPanel(this.bot));
      return null;
    } catch (error) {
      return friendly(error);
    }
  }

  async postRolePanel(channelId: string): Promise<string | null> {
    try {
      await this.bot.send(channelId, rolePanel(this.bot));
      return null;
    } catch (error) {
      return error instanceof DiscordError ? friendly(error) : detail(error);
    }
  }

  async diagnostics() {
    return this.bot.diagnostics();
  }

  /** The bot's console lines, newest first. */
  async consoleLines(opts: { after?: number; before?: number; limit?: number } = {}) {
    return this.bot.store.lines(opts);
  }

  async clearConsole() {
    this.bot.store.clearLines();
    this.bot.say("info", "console", "Console cleared");
  }

  async registerServerCommands(): Promise<string | null> {
    return this.bot.syncServerCommands(true);
  }

  /** A DM from Refract itself, such as a moderation notice (src/server/discord-notice.ts). */
  async notify(discordId: string, message: unknown): Promise<boolean> {
    if (!/^\d{5,25}$/.test(discordId)) return false;
    const sent = await this.bot.dm(discordId, message as MessageData);
    this.bot.say(
      sent ? "info" : "warn",
      "notices",
      sent
        ? `Sent a Refract moderation notice to ${discordId}`
        : `Couldn't DM ${discordId} a Refract moderation notice (DMs closed, or no shared server)`,
    );
    return sent;
  }

  async testChannels() {
    return this.bot.testChannels();
  }

  async resyncAutomod() {
    return syncAutomod(this.bot);
  }

  /** Tries the privileged intents again (after they're switched on), and a stopped token. */
  async retry(): Promise<GatewayStatus> {
    await this.ctx.storage.delete(["limited", "stopped"]);
    this.status.lastError = null;
    if (this.ws) this.drop(this.ws, "fresh", 4000);
    else await this.connectIfNeeded();
    return this.getStatus();
  }

  /** A button, form or server command from the site's interactions endpoint. */
  async interaction(i: unknown): Promise<Reply> {
    return this.bot.interaction(i as Interaction);
  }

  /** Another bot's connection, which only shares this object's time in memory (gateway-relay.ts). */
  async relay(discord: string, back: Back): Promise<void> {
    await relay(discord, back);
  }

  /** The watchdog: re-arms itself, reconnects when the connection is gone, and runs timers. */
  async alarm() {
    await this.connectIfNeeded();
    await this.bot.tick();
  }

  /**
   * A note saved for the current token ("stopped": Discord refuses it; "limited": the privileged
   * intents aren't switched on). A new token clears both.
   */
  private async flag(key: "stopped" | "limited") {
    const token = this.env.DISCORD_BOT_TOKEN;
    if (!token) return key === "stopped" ? "DISCORD_BOT_TOKEN is not set." : null;
    const saved = await this.ctx.storage.get<{ token: string; reason: string }>(key);
    if (!saved) return null;
    if (saved.token === (await hash(token))) return saved.reason;
    await this.ctx.storage.delete(key);
    return null;
  }

  private async setFlag(key: "stopped" | "limited", reason: string) {
    await this.ctx.storage.put(key, {
      token: await hash(this.env.DISCORD_BOT_TOKEN ?? ""),
      reason,
    });
  }

  private async connectIfNeeded() {
    await this.ctx.storage.setAlarm(Date.now() + WATCHDOG_MS);
    if (this.ws || this.connecting || (await this.flag("stopped"))) return;
    this.connecting = true;
    try {
      const res = await fetch(connectUrl(this.session).replace(/^wss:/, "https:"), {
        headers: { Upgrade: "websocket" },
      });
      const ws = res.webSocket;
      if (!ws) throw new Error(`Discord didn't open the gateway (${res.status})`);
      ws.accept();
      this.ws = ws;
      this.acked = true;
      const intents = (await this.flag("limited")) ? LIMITED_INTENTS : FULL_INTENTS;
      ws.addEventListener("message", (e) => this.onMessage(ws, e.data, intents));
      ws.addEventListener("close", (e) => this.onClose(ws, e.code, e.reason));
      ws.addEventListener("error", () => this.onClose(ws, 1006, "error"));
    } catch (error) {
      this.status.lastError = error instanceof Error ? error.message : String(error);
      this.bot.say("error", "gateway", `Couldn't connect: ${this.status.lastError}`);
    } finally {
      this.connecting = false;
    }
  }

  private send(ws: WebSocket, payload: Payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Closed under us: the close handler reconnects.
    }
  }

  private async onMessage(ws: WebSocket, data: unknown, intents: number) {
    if (ws !== this.ws || typeof data !== "string") return;
    let msg: Payload;
    try {
      msg = JSON.parse(data) as Payload;
    } catch {
      return;
    }
    const step = onPayload(this.session, msg, this.env.DISCORD_BOT_TOKEN ?? "", intents);
    this.session = step.session;
    for (const p of step.send) this.send(ws, p);
    if (step.acked) this.acked = true;
    if (step.heartbeatMs) this.startHeartbeat(ws, step.heartbeatMs);
    if (step.ready) {
      this.status = { ...this.status, connected: true, since: Date.now(), lastError: null };
      if (step.ready !== "resumed") {
        this.status.tag = step.ready.tag;
        await this.bot.onReady(step.ready.userId, step.ready.appId);
        this.bot.say("info", "gateway", `Online as ${step.ready.tag}`);
        await this.syncCommands(step.ready.appId);
      } else this.bot.say("info", "gateway", "Connection resumed");
    }
    if (step.dispatch) {
      const { t, d } = step.dispatch;
      // Events are handled alongside the connection, never holding it up.
      this.ctx.waitUntil(this.bot.onDispatch(t, d).catch((error) => this.bot.report(t, error)));
    }
    if (step.reconnect) this.drop(ws, step.reconnect, 4000);
  }

  private startHeartbeat(ws: WebSocket, every: number) {
    if (this.beat) clearInterval(this.beat);
    this.acked = true;
    this.beat = setInterval(() => {
      if (ws !== this.ws) return;
      // No answer to the last beat: the connection is dead even if it looks open.
      if (!this.acked) return this.drop(ws, "resume", 4000);
      this.acked = false;
      this.send(ws, heartbeat(this.session));
    }, every);
  }

  private drop(ws: WebSocket, next: "resume" | "fresh", code: number) {
    try {
      ws.close(code, "reconnecting");
    } catch {
      // Already closed.
    }
    void this.onClose(ws, code, "reconnecting", next);
  }

  private async onClose(ws: WebSocket, code: number, reason: string, next?: "resume" | "fresh") {
    if (ws !== this.ws) return;
    this.ws = null;
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.status.connected = false;
    let then = next ?? afterClose(code);
    this.bot.say(
      then === "resume" ? "info" : "warn",
      "gateway",
      `Connection closed (${code}${reason ? ` ${reason}` : ""}), next: ${then}`,
    );
    if (then === "stop") {
      const why =
        code === 4004
          ? "Discord rejected the bot token. Reset it in the Developer Portal and save the new one as DISCORD_BOT_TOKEN."
          : `Discord closed the connection for good (code ${code}).`;
      this.status.lastError = why;
      await this.setFlag("stopped", why);
      return;
    }
    if (then === "limited") {
      // Keep running without member events and message text until the intents are switched on.
      await this.setFlag(
        "limited",
        "Server Members Intent and Message Content Intent are off in the Developer Portal.",
      );
      then = "fresh";
    }
    if (then === "fresh") this.session = NO_SESSION;
    // Discord asks for a short wait before logging in again; resuming can go straight away.
    await this.ctx.storage.setAlarm(Date.now() + (then === "fresh" ? 5_000 : 1_000));
  }

  /** Registers the global slash commands (/profile, /link) when they changed. */
  private async syncCommands(appId: string) {
    const body = JSON.stringify(COMMANDS);
    const version = await hash(`${appId}:${body}`);
    if ((await this.ctx.storage.get("commands")) === version) return;
    const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
      method: "PUT",
      headers: {
        authorization: `Bot ${this.env.DISCORD_BOT_TOKEN}`,
        "content-type": "application/json",
      },
      body,
    });
    if (!res.ok) {
      this.bot.say(
        "error",
        "commands",
        `Global commands weren't registered (${res.status}): ${(await res.text()).slice(0, 300)}`,
      );
      return;
    }
    await this.ctx.storage.put("commands", version);
    this.bot.say(
      "info",
      "commands",
      `Global commands registered: ${COMMANDS.map((c) => `/${c.name}`).join(", ")}`,
    );
  }
}
