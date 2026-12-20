import { z } from "zod";
import { PROFILE_ACTIONS } from "./media";

/**
 * The Refract bot's settings for its one server, saved in the DiscordGateway Durable Object and
 * edited in the admin console (/admin/discord). Every field has a default, so an old saved copy
 * still reads after fields are added.
 */

const snowflake = z.string().regex(/^\d{15,22}$/);
const channel = snowflake.nullable().catch(null).default(null);
const ids = (max: number) => z.array(snowflake).max(max).catch([]).default([]);
const text = (max: number, fallback: string) =>
  z.string().trim().max(max).catch(fallback).default(fallback);

export const moderationConfig = z.object({
  /** Where every moderation action is recorded. */
  logChannel: channel,
  /** Tell members by DM when they're warned, timed out, kicked or banned. */
  dmMembers: z.boolean().catch(true).default(true),
  /** Time a member out automatically once they reach this many active warnings (0: never). */
  warnLimit: z.number().int().min(0).max(20).catch(0).default(0),
  warnTimeoutMinutes: z.number().int().min(1).max(40_320).catch(60).default(60),
});

export const automodConfig = z.object({
  enabled: z.boolean().catch(false).default(false),
  blockInvites: z.boolean().catch(true).default(true),
  blockLinks: z.boolean().catch(false).default(false),
  /** Sites still allowed when links are blocked, like "youtube.com". */
  allowedSites: z
    .array(z.string().trim().toLowerCase().min(3).max(60))
    .max(50)
    .catch([])
    .default([]),
  blockedWords: z.array(z.string().trim().min(1).max(60)).max(500).catch([]).default([]),
  profanity: z.boolean().catch(false).default(false),
  sexual: z.boolean().catch(true).default(true),
  slurs: z.boolean().catch(true).default(true),
  spam: z.boolean().catch(true).default(true),
  /** Block messages that mention more than this many people or roles (0: off). */
  mentionLimit: z.number().int().min(0).max(50).catch(8).default(8),
  /** Time out people who post blocked words or mass mentions for this long (0: just block). */
  timeoutMinutes: z.number().int().min(0).max(40_320).catch(0).default(0),
  /** Also check messages with Workers AI, like the site's auto-mod. Removes what it flags. */
  ai: z.boolean().catch(false).default(false),
  /** With the AI check: pictures in messages too (uploads, GIFs, stickers, a still of videos). */
  aiMedia: z.boolean().catch(true).default(true),
  /** With the AI check: names, avatars and banners, when people join or change them. */
  aiProfiles: z.boolean().catch(true).default(true),
  /** What happens to a flagged profile, on top of an alert and a fixed nickname. */
  profileAction: z.enum(PROFILE_ACTIONS).catch("alert").default("alert"),
  alertChannel: channel,
  exemptRoles: ids(20),
  exemptChannels: ids(50),
});

export const logsConfig = z.object({
  channel,
  messages: z.boolean().catch(true).default(true),
  members: z.boolean().catch(true).default(true),
  server: z.boolean().catch(true).default(true),
  ignoredChannels: ids(50),
});

export const ticketsConfig = z.object({
  enabled: z.boolean().catch(false).default(false),
  /** The category new ticket channels go in. */
  category: channel,
  staffRoles: ids(10),
  transcriptChannel: channel,
  panelTitle: text(100, "Need help?"),
  panelText: text(1000, "Press the button below to open a private ticket with the staff team."),
  /** Tickets one member can have open at a time. */
  maxOpen: z.number().int().min(1).max(5).catch(1).default(1),
});

export const levelReward = z.object({
  level: z.number().int().min(1).max(500),
  role: snowflake,
});

export const levelingConfig = z.object({
  enabled: z.boolean().catch(false).default(false),
  /** Where level-ups are announced: off, in the channel the member talked in, or one channel. */
  announce: z.enum(["off", "same", "channel"]).catch("same").default("same"),
  channel,
  message: text(300, "{user} reached **level {level}**!"),
  rewards: z.array(levelReward).max(25).catch([]).default([]),
  /** Keep lower reward roles when a member reaches a higher one. */
  stackRewards: z.boolean().catch(true).default(true),
  ignoredChannels: ids(50),
  noXpRoles: ids(10),
});

export const botConfig = z.object({
  guildId: snowflake.nullable().catch(null).default(null),
  moderation: moderationConfig
    .catch(moderationConfig.parse({}))
    .default(moderationConfig.parse({})),
  automod: automodConfig.catch(automodConfig.parse({})).default(automodConfig.parse({})),
  logs: logsConfig.catch(logsConfig.parse({})).default(logsConfig.parse({})),
  tickets: ticketsConfig.catch(ticketsConfig.parse({})).default(ticketsConfig.parse({})),
  leveling: levelingConfig.catch(levelingConfig.parse({})).default(levelingConfig.parse({})),
});

export type BotConfig = z.infer<typeof botConfig>;
export type BotSection = Exclude<keyof BotConfig, "guildId">;

export const SECTIONS = {
  moderation: moderationConfig,
  automod: automodConfig,
  logs: logsConfig,
  tickets: ticketsConfig,
  leveling: levelingConfig,
} as const satisfies Record<BotSection, z.ZodType>;

export const readConfig = (saved: unknown): BotConfig => botConfig.parse(saved ?? {});

/** What the admin console needs to show pickers for the server's channels and roles. */
export type GuildChannel = { id: string; name: string; type: number; parent: string | null };
export type GuildRole = { id: string; name: string; color: number; managed: boolean };
export type GuildSummary = { id: string; name: string; icon: string | null };
export type GuildDetails = GuildSummary & {
  memberCount: number | null;
  channels: GuildChannel[];
  roles: GuildRole[];
};

export type BotStatus = {
  configured: boolean;
  connected: boolean;
  tag: string | null;
  since: number | null;
  stopped: string | null;
  lastError: string | null;
  /** Discord refused the Server Members and Message Content intents: logs and AI checks are limited. */
  limited: boolean;
};

export type BotState = {
  status: BotStatus;
  config: BotConfig;
  guilds: GuildSummary[];
  guild: GuildDetails | null;
  /** The bot's own permissions in the server, as a bit string, when known. */
  permissions: string | null;
};
