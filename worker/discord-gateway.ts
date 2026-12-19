import { DurableObject } from "cloudflare:workers";
import { COMMANDS } from "../src/lib/discord";
import {
  afterClose,
  connectUrl,
  heartbeat,
  NO_SESSION,
  onPayload,
  type Payload,
  type Session,
} from "../src/lib/discord-gateway";

type Env = { DISCORD_BOT_TOKEN?: string };

/** What the admin console shows. */
export type GatewayStatus = {
  configured: boolean;
  connected: boolean;
  tag: string | null;
  since: number | null;
  stopped: string | null;
  lastError: string | null;
};

/** How often the alarm checks the connection, and brings it back after a restart. */
const WATCHDOG_MS = 30_000;

const hash = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/**
 * One instance ("main") keeps the Refract Discord app connected to Discord's gateway around the
 * clock, so it shows as online with a status, and keeps its slash commands registered. The site
 * answers the commands themselves over HTTP (src/app/api/discord/interactions).
 *
 * An outgoing WebSocket can't hibernate, so this object stays in memory the whole time. If it's
 * restarted (a deploy, a move), the alarm brings it back and it resumes its Discord session.
 */
export class DiscordGateway extends DurableObject<Env> {
  private ws: WebSocket | null = null;
  private session: Session = NO_SESSION;
  private beat: ReturnType<typeof setInterval> | null = null;
  private acked = true;
  private connecting = false;
  private status: Omit<GatewayStatus, "configured" | "stopped"> = {
    connected: false,
    tag: null,
    since: null,
    lastError: null,
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.session = (await ctx.storage.get<Session>("session")) ?? NO_SESSION;
    });
  }

  /** Called by the cron trigger and the admin console: connect if we aren't. */
  async ensure(): Promise<GatewayStatus> {
    await this.connectIfNeeded();
    return this.getStatus();
  }

  async getStatus(): Promise<GatewayStatus> {
    const stopped = await this.stoppedReason();
    return { ...this.status, configured: !!this.env.DISCORD_BOT_TOKEN, stopped };
  }

  /** The watchdog: re-arms itself, and reconnects when the connection is gone. */
  async alarm() {
    await this.connectIfNeeded();
  }

  /** A refusal from Discord for the current token, if any. A new token clears it. */
  private async stoppedReason() {
    const token = this.env.DISCORD_BOT_TOKEN;
    if (!token) return "DISCORD_BOT_TOKEN is not set.";
    const stop = await this.ctx.storage.get<{ token: string; reason: string }>("stopped");
    if (!stop) return null;
    if (stop.token === (await hash(token))) return stop.reason;
    await this.ctx.storage.delete("stopped");
    return null;
  }

  private async connectIfNeeded() {
    await this.ctx.storage.setAlarm(Date.now() + WATCHDOG_MS);
    if (this.ws || this.connecting || (await this.stoppedReason())) return;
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
      ws.addEventListener("message", (e) => this.onMessage(ws, e.data));
      ws.addEventListener("close", (e) => this.onClose(ws, e.code, e.reason));
      ws.addEventListener("error", () => this.onClose(ws, 1006, "error"));
    } catch (error) {
      this.status.lastError = error instanceof Error ? error.message : String(error);
      console.error("discord gateway connect failed", this.status.lastError);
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

  private async onMessage(ws: WebSocket, data: unknown) {
    if (ws !== this.ws || typeof data !== "string") return;
    let msg: Payload;
    try {
      msg = JSON.parse(data) as Payload;
    } catch {
      return;
    }
    const step = onPayload(this.session, msg, this.env.DISCORD_BOT_TOKEN ?? "");
    const resumable = step.session.id !== this.session.id;
    this.session = step.session;
    for (const p of step.send) this.send(ws, p);
    if (step.acked) this.acked = true;
    if (step.heartbeatMs) this.startHeartbeat(ws, step.heartbeatMs);
    if (step.ready) {
      this.status = { ...this.status, connected: true, since: Date.now(), lastError: null };
      if (step.ready !== "resumed") {
        this.status.tag = step.ready.tag;
        console.log(`discord gateway online as ${step.ready.tag}`);
        await this.syncCommands(step.ready.appId);
      } else console.log("discord gateway resumed");
    }
    // Save the session when it changes, and the sequence now and then (not on every event).
    if (resumable || step.ready) await this.ctx.storage.put("session", this.session);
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
      void this.ctx.storage.put("session", this.session);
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
    const then = next ?? afterClose(code);
    console.warn(`discord gateway closed (${code} ${reason}), next: ${then}`);
    if (then === "stop") {
      const why =
        code === 4004
          ? "Discord rejected the bot token. Reset it in the Developer Portal and save the new one as DISCORD_BOT_TOKEN."
          : `Discord closed the connection for good (code ${code}).`;
      this.status.lastError = why;
      await this.ctx.storage.put("stopped", {
        token: await hash(this.env.DISCORD_BOT_TOKEN ?? ""),
        reason: why,
      });
      return;
    }
    if (then === "fresh") {
      this.session = NO_SESSION;
      await this.ctx.storage.put("session", NO_SESSION);
    }
    // Discord asks for a short wait before logging in again; resuming can go straight away.
    await this.ctx.storage.setAlarm(Date.now() + (then === "fresh" ? 5_000 : 1_000));
  }

  /** Registers the slash commands when they changed since we last did. */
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
      console.error("discord command registration failed", res.status, await res.text());
      return;
    }
    await this.ctx.storage.put("commands", version);
    console.log(`discord commands registered: ${COMMANDS.map((c) => `/${c.name}`).join(", ")}`);
  }
}
