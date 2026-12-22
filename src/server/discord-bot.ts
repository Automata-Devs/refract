import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { BotSection, BotState, BotStatus } from "@/lib/discord-bot/config";

/**
 * The site's side of the Refract bot. The bot itself runs in the DiscordGateway Durable Object
 * (worker/discord-gateway.ts); these call it over RPC. Every function returns null where there's
 * no Worker binding, such as local development.
 */

export type BotStats = { cases: number; openTickets: number; messages: number };
export type BotPage = BotState & { stats: BotStats };
export type BotDiagnostics = {
  events: Record<string, number>;
  problems: { at: number; where: string; message: string }[];
  commands: string[] | null;
  commandsError: string | null;
  commandsSyncedAt: number | null;
};
export type ConsoleLine = {
  id: number;
  at: number;
  level: "info" | "warn" | "error";
  source: string;
  message: string;
};
export type ConsoleQuery = { after?: number; before?: number; limit?: number };

export type ChannelTest = { name: string; ok: boolean; error: string | null };

type Stub = {
  ensure(): Promise<BotStatus>;
  state(): Promise<BotPage>;
  saveSection(section: BotSection, value: unknown): Promise<string | null>;
  chooseGuild(guildId: string): Promise<void>;
  postTicketPanel(channelId: string): Promise<string | null>;
  postRolePanel(channelId: string): Promise<string | null>;
  resyncAutomod(): Promise<string | null>;
  retry(): Promise<BotStatus>;
  diagnostics(): Promise<BotDiagnostics>;
  consoleLines(opts: ConsoleQuery): Promise<ConsoleLine[]>;
  clearConsole(): Promise<void>;
  registerServerCommands(): Promise<string | null>;
  testChannels(): Promise<ChannelTest[]>;
  interaction(i: unknown): Promise<{ type: number; data?: unknown }>;
  notify(discordId: string, message: unknown): Promise<boolean>;
};

async function stub(): Promise<Stub | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const ns = (env as { DISCORD_GATEWAY?: { getByName(name: string): Stub } }).DISCORD_GATEWAY;
    return ns ? ns.getByName("main") : null;
  } catch {
    return null;
  }
}

export async function botState() {
  const s = await stub();
  return s ? s.state() : null;
}

export async function botDiagnostics() {
  const s = await stub();
  return s ? s.diagnostics() : null;
}

/** The bot's console, newest first; null without a Worker binding. */
export async function botConsole(opts: ConsoleQuery = {}) {
  const s = await stub();
  return s ? s.consoleLines(opts) : null;
}

export const clearBotConsole = () => withBot((s) => s.clearConsole());

/** The bot's answer to a button, form or server command. */
export async function botInteraction(i: unknown) {
  const s = await stub();
  return s ? s.interaction(i) : null;
}

/** Sends someone a DM from the bot. False when it couldn't, or without a Worker binding. */
export async function sendBotDm(discordId: string, message: unknown) {
  const s = await stub();
  return s ? s.notify(discordId, message) : false;
}

async function withBot<T>(run: (s: Stub) => Promise<T>): Promise<T> {
  const s = await stub();
  if (!s) throw new Error("The bot only runs on the deployed site.");
  return run(s);
}

export const saveBotSection = (section: BotSection, value: unknown) =>
  withBot((s) => s.saveSection(section, value));
export const chooseBotGuild = (guildId: string) => withBot((s) => s.chooseGuild(guildId));
export const postTicketPanel = (channelId: string) => withBot((s) => s.postTicketPanel(channelId));
export const postRolePanel = (channelId: string) => withBot((s) => s.postRolePanel(channelId));
export const resyncAutomod = () => withBot((s) => s.resyncAutomod());
export const retryBot = () => withBot((s) => s.retry());
export const registerServerCommands = () => withBot((s) => s.registerServerCommands());
export const testBotChannels = () => withBot((s) => s.testChannels());
