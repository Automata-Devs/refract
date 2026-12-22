import { hasAll, perms } from "./permissions";

/**
 * The bot's commands in Refract's own server, registered there only (the global /profile and
 * /link live in lib/discord.ts). Staff commands are hidden from members who lack the permission;
 * server admins can change who sees what in Server Settings → Integrations.
 */

/** Right-click commands (Apps in the menu of a person or message) take no description. */
export const MENU = { REPORT: "Report to staff", HISTORY: "Moderation history" } as const;

const T = { SUB: 1, STRING: 3, INTEGER: 4, BOOLEAN: 5, USER: 6, CHANNEL: 7, ROLE: 8 } as const;
const TEXT_CHANNELS = [0, 5];

const user = (description: string, required = true) => ({
  type: T.USER,
  name: "user",
  description,
  required,
});
const reason = (required = false) => ({
  type: T.STRING,
  name: "reason",
  description: "Why (shown in the mod log and the audit log)",
  required,
  max_length: 400,
});
const caseNumber = {
  type: T.INTEGER,
  name: "case",
  description: "The case number",
  required: true,
  min_value: 1,
};
const channel = (description: string) => ({
  type: T.CHANNEL,
  name: "channel",
  description,
  required: false,
  channel_types: TEXT_CHANNELS,
});

// Server commands take no `contexts` or `integration_types`: Discord documents those for global
// commands only, and server commands sent with them didn't show up.
const server = {};

export const SERVER_COMMANDS = [
  // Moderation
  {
    name: "ban",
    description: "Ban someone from the server",
    default_member_permissions: perms("BAN_MEMBERS"),
    ...server,
    options: [
      user("Who to ban"),
      reason(),
      {
        type: T.INTEGER,
        name: "delete_messages",
        description: "Also delete their recent messages",
        required: false,
        choices: [
          { name: "Don't delete any", value: 0 },
          { name: "Last hour", value: 3600 },
          { name: "Last 24 hours", value: 86400 },
          { name: "Last 7 days", value: 604800 },
        ],
      },
      {
        type: T.STRING,
        name: "duration",
        description: "Lift the ban by itself after this long, like 3d or 2w",
        required: false,
        max_length: 20,
      },
    ],
  },
  {
    name: "unban",
    description: "Lift a ban",
    default_member_permissions: perms("BAN_MEMBERS"),
    ...server,
    options: [
      {
        type: T.STRING,
        name: "user_id",
        description: "Pick a banned member, or paste their user ID",
        required: true,
        autocomplete: true,
      },
      reason(),
    ],
  },
  {
    name: "kick",
    description: "Remove someone from the server (they can rejoin)",
    default_member_permissions: perms("KICK_MEMBERS"),
    ...server,
    options: [user("Who to kick"), reason()],
  },
  {
    name: "timeout",
    description: "Stop someone from talking for a while",
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
    options: [
      user("Who to time out"),
      {
        type: T.STRING,
        name: "duration",
        description: "How long, like 10m, 2h or 1d (at most 28 days)",
        required: true,
        max_length: 20,
      },
      reason(),
    ],
  },
  {
    name: "untimeout",
    description: "End someone's timeout early",
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
    options: [user("Whose timeout to end"), reason()],
  },
  {
    name: "warn",
    description: "Give someone a warning",
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
    options: [user("Who to warn"), reason(true)],
  },
  {
    name: "warnings",
    description: "See or remove warnings",
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
    options: [
      {
        type: T.SUB,
        name: "list",
        description: "Someone's warnings and moderation history",
        options: [user("Whose history")],
      },
      {
        type: T.SUB,
        name: "remove",
        description: "Remove one warning by its case number",
        options: [
          {
            type: T.INTEGER,
            name: "case",
            description: "The case number",
            required: true,
            min_value: 1,
          },
        ],
      },
      {
        type: T.SUB,
        name: "clear",
        description: "Remove all of someone's warnings",
        options: [user("Whose warnings")],
      },
    ],
  },
  {
    name: "case",
    description: "Look up or correct a moderation case",
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
    options: [
      {
        type: T.SUB,
        name: "view",
        description: "Show one case",
        options: [caseNumber],
      },
      {
        type: T.SUB,
        name: "reason",
        description: "Change a case's reason, in the mod log too",
        options: [caseNumber, reason(true)],
      },
    ],
  },
  {
    name: "purge",
    description: "Delete recent messages in this channel",
    default_member_permissions: perms("MANAGE_MESSAGES"),
    ...server,
    options: [
      {
        type: T.INTEGER,
        name: "amount",
        description: "How many messages to look through (1–100)",
        required: true,
        min_value: 1,
        max_value: 100,
      },
      user("Only delete this person's messages", false),
      {
        type: T.STRING,
        name: "contains",
        description: "Only delete messages containing this text",
        required: false,
        max_length: 100,
      },
    ],
  },
  {
    name: "slowmode",
    description: "Set how often people can send messages in a channel",
    default_member_permissions: perms("MANAGE_CHANNELS"),
    ...server,
    options: [
      {
        type: T.STRING,
        name: "delay",
        description: 'Like 5s, 1m or 2h; "off" to turn it off',
        required: true,
        max_length: 20,
      },
      channel("Which channel (this one if left out)"),
    ],
  },
  {
    name: "lock",
    description: "Stop members from sending messages in a channel",
    default_member_permissions: perms("MANAGE_CHANNELS"),
    ...server,
    options: [channel("Which channel (this one if left out)"), reason()],
  },
  {
    name: "unlock",
    description: "Let members send messages in a channel again",
    default_member_permissions: perms("MANAGE_CHANNELS"),
    ...server,
    options: [channel("Which channel (this one if left out)"), reason()],
  },
  // Tickets
  {
    name: "ticket",
    description: "Manage this ticket",
    ...server,
    options: [
      {
        type: T.SUB,
        name: "close",
        description: "Close this ticket and save a transcript",
        options: [reason()],
      },
      {
        type: T.SUB,
        name: "add",
        description: "Add someone to this ticket",
        options: [user("Who to add")],
      },
      {
        type: T.SUB,
        name: "remove",
        description: "Remove someone from this ticket",
        options: [user("Who to remove")],
      },
    ],
  },
  // Utility
  { name: "help", description: "What the bot can do", ...server },
  { name: "reminders", description: "See and cancel your reminders", ...server },
  {
    name: "poll",
    description: "Start a poll",
    ...server,
    options: [
      {
        type: T.STRING,
        name: "question",
        description: "What to ask",
        required: true,
        max_length: 300,
      },
      {
        type: T.STRING,
        name: "answers",
        description: "The answers, split with | (like: Pizza | Tacos | Sushi)",
        required: true,
        max_length: 600,
      },
      {
        type: T.INTEGER,
        name: "hours",
        description: "How long it runs (default 24 hours)",
        required: false,
        min_value: 1,
        max_value: 768,
      },
      {
        type: T.BOOLEAN,
        name: "multiple",
        description: "Let people pick more than one answer",
        required: false,
      },
    ],
  },
  {
    name: "remind",
    description: "Get a reminder later",
    ...server,
    options: [
      {
        type: T.STRING,
        name: "in",
        description: "When, like 10m, 2h or 3d",
        required: true,
        max_length: 20,
      },
      {
        type: T.STRING,
        name: "about",
        description: "What to remind you about",
        required: true,
        max_length: 500,
      },
    ],
  },
  {
    name: "giveaway",
    description: "Run a giveaway",
    default_member_permissions: perms("MANAGE_GUILD"),
    ...server,
    options: [
      {
        type: T.SUB,
        name: "start",
        description: "Start a giveaway",
        options: [
          {
            type: T.STRING,
            name: "prize",
            description: "What's being given away",
            required: true,
            max_length: 200,
          },
          {
            type: T.STRING,
            name: "duration",
            description: "How long it runs, like 1h or 3d",
            required: true,
            max_length: 20,
          },
          {
            type: T.INTEGER,
            name: "winners",
            description: "How many winners (default 1)",
            required: false,
            min_value: 1,
            max_value: 20,
          },
          channel("Where to post it (this channel if left out)"),
        ],
      },
      {
        type: T.SUB,
        name: "end",
        description: "End a giveaway now and pick the winners",
        options: [
          {
            type: T.STRING,
            name: "message_id",
            description: "Pick a giveaway, or paste its message ID",
            required: true,
            autocomplete: true,
          },
        ],
      },
      {
        type: T.SUB,
        name: "reroll",
        description: "Pick new winners for an ended giveaway",
        options: [
          {
            type: T.STRING,
            name: "message_id",
            description: "Pick a giveaway, or paste its message ID",
            required: true,
            autocomplete: true,
          },
        ],
      },
    ],
  },
  {
    name: "announce",
    description: "Post a styled announcement",
    default_member_permissions: perms("MANAGE_MESSAGES"),
    ...server,
    options: [
      {
        type: T.CHANNEL,
        name: "channel",
        description: "Where to post it",
        required: true,
        channel_types: TEXT_CHANNELS,
      },
      { type: T.ROLE, name: "ping", description: "A role to notify", required: false },
    ],
  },
  { name: "serverinfo", description: "About this server", ...server },
  {
    name: "userinfo",
    description: "About a member",
    ...server,
    options: [user("Who (you if left out)", false)],
  },
  {
    name: "avatar",
    description: "Show someone's avatar full size",
    ...server,
    options: [user("Whose (yours if left out)", false)],
  },
  // Leveling
  {
    name: "rank",
    description: "Your level and XP",
    ...server,
    options: [user("Whose (yours if left out)", false)],
  },
  { name: "leaderboard", description: "The most active members", ...server },
  {
    name: "xp",
    description: "Change someone's level",
    default_member_permissions: perms("MANAGE_GUILD"),
    ...server,
    options: [
      {
        type: T.SUB,
        name: "set",
        description: "Set someone's level",
        options: [
          user("Whose level"),
          {
            type: T.INTEGER,
            name: "level",
            description: "The new level",
            required: true,
            min_value: 0,
            max_value: 500,
          },
        ],
      },
      {
        type: T.SUB,
        name: "reset",
        description: "Reset someone's XP to zero",
        options: [user("Whose XP")],
      },
    ],
  },
  // Right-click menus
  { type: 3, name: MENU.REPORT, ...server },
  {
    type: 2,
    name: MENU.HISTORY,
    default_member_permissions: perms("MODERATE_MEMBERS"),
    ...server,
  },
] as const;

/** For /help and the admin console. The right-click commands are explained in words there. */
export const COMMAND_GROUPS: { title: string; names: string[] }[] = [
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
      "case",
      "purge",
      "slowmode",
      "lock",
      "unlock",
    ],
  },
  { title: "Tickets", names: ["ticket"] },
  {
    title: "Utility",
    names: [
      "help",
      "poll",
      "remind",
      "reminders",
      "giveaway",
      "announce",
      "serverinfo",
      "userinfo",
      "avatar",
    ],
  },
  { title: "Levels", names: ["rank", "leaderboard", "xp"] },
];

type CommandInfo = {
  name: string;
  description: string;
  staff: boolean;
  /** Commands with subcommands can't be linked to by their name alone. */
  hasSubcommands: boolean;
};

/** The groups with their commands' details. With `permissions`, only those that member can use. */
export function commandGroups(permissions?: string | null) {
  return COMMAND_GROUPS.map((g) => ({
    title: g.title,
    commands: g.names.flatMap((name): CommandInfo[] => {
      const c = SERVER_COMMANDS.find((x) => x.name === name);
      if (!c || !("description" in c)) return [];
      const need = "default_member_permissions" in c ? c.default_member_permissions : null;
      if (permissions !== undefined && need && !hasAll(permissions, need)) return [];
      const options: readonly { type: number }[] = "options" in c ? c.options : [];
      return [
        {
          name,
          description: c.description,
          staff: !!need,
          hasSubcommands: options.some((o) => o.type === T.SUB),
        },
      ];
    }),
  })).filter((g) => g.commands.length);
}
