"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { SECTIONS, type BotSection } from "@/lib/discord-bot/config";
import { audit } from "@/server/audit";
import {
  botConsole,
  chooseBotGuild,
  clearBotConsole,
  postRolePanel,
  postTicketPanel,
  registerServerCommands,
  testBotChannels,
  resyncAutomod,
  retryBot,
  saveBotSection,
} from "@/server/discord-bot";
import { requireAdmin } from "@/server/session";

const snowflake = z.string().regex(/^\d{15,22}$/, "Pick one from the list");
const sectionNames = Object.keys(SECTIONS) as [BotSection, ...BotSection[]];

async function guarded(fn: (meId: string) => Promise<ActionResult>): Promise<ActionResult> {
  const me = await requireAdmin();
  try {
    const res = await fn(me.id);
    revalidatePath("/admin/discord");
    return res;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The bot didn't answer." };
  }
}

/** Saves one settings section of the Refract bot. */
export async function saveBotSettings(input: unknown): Promise<ActionResult> {
  const head = z.object({ section: z.enum(sectionNames), value: z.unknown() }).safeParse(input);
  if (!head.success) return fromZodError(head.error);
  const parsed = SECTIONS[head.data.section].safeParse(head.data.value);
  if (!parsed.success) return fromZodError(parsed.error);
  return guarded(async (meId) => {
    const warning = await saveBotSection(head.data.section, parsed.data);
    await audit(
      meId,
      "admin.discord_bot",
      { type: "app", id: "discord" },
      { section: head.data.section },
    );
    return warning
      ? { ok: false, error: `Saved, but: ${warning}` }
      : { ok: true, message: "Saved." };
  });
}

export async function chooseServer(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ guildId: snowflake }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  return guarded(async (meId) => {
    await chooseBotGuild(parsed.data.guildId);
    await audit(
      meId,
      "admin.discord_bot",
      { type: "app", id: "discord" },
      { server: parsed.data.guildId },
    );
    return { ok: true, message: "Switched. The bot is reconnecting to load the server." };
  });
}

export async function postPanel(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ channelId: snowflake }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  return guarded(async () => {
    const error = await postTicketPanel(parsed.data.channelId);
    return error ? { ok: false, error } : { ok: true, message: "Posted the ticket panel." };
  });
}

export async function postRoles(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ channelId: snowflake }).safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  return guarded(async () => {
    const error = await postRolePanel(parsed.data.channelId);
    return error ? { ok: false, error } : { ok: true, message: "Posted the role menu." };
  });
}

export async function syncAutomodRules(): Promise<ActionResult> {
  return guarded(async () => {
    const error = await resyncAutomod();
    return error ? { ok: false, error } : { ok: true, message: "AutoMod rules are up to date." };
  });
}

export async function reconnectBot(): Promise<ActionResult> {
  return guarded(async () => {
    await retryBot();
    return { ok: true, message: "Reconnecting. Refresh in a few seconds." };
  });
}

export async function reregisterCommands(): Promise<ActionResult> {
  return guarded(async () => {
    const error = await registerServerCommands();
    return error
      ? { ok: false, error }
      : { ok: true, message: "Registered. Restart Discord if they don't show within a minute." };
  });
}

export async function testChannels(): Promise<ActionResult> {
  return guarded(async () => {
    const results = await testBotChannels();
    if (!results.length)
      return { ok: false, error: "No channels are set yet. Pick some below and save." };
    const failed = results.filter((r) => !r.ok);
    return failed.length
      ? { ok: false, error: failed.map((r) => `${r.name}: ${r.error}`).join(" ") }
      : { ok: true, message: `Sent a test message to: ${results.map((r) => r.name).join(", ")}.` };
  });
}

/** Console lines newer than `after` (live updates) or older than `before` (load more). */
export async function readBotConsole(input: unknown) {
  await requireAdmin();
  const q = z
    .object({
      after: z.number().int().nonnegative().optional(),
      before: z.number().int().positive().optional(),
    })
    .catch({})
    .parse(input);
  try {
    return { ok: true as const, lines: (await botConsole({ ...q, limit: 200 })) ?? [] };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "The bot didn't answer.",
    };
  }
}

export async function clearConsole(): Promise<ActionResult> {
  return guarded(async (meId) => {
    await clearBotConsole();
    await audit(meId, "discord.console_clear");
    return { ok: true };
  });
}
