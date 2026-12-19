import type { BotConfig } from "./config";

/**
 * The server's AutoMod rules, run by Discord itself (it blocks messages before anyone sees them,
 * and costs the bot nothing per message). The bot only creates, updates and removes the rules it
 * owns: the ones whose names start with PREFIX. Rules others made in Server Settings stay.
 */

export const PREFIX = "Refract · ";

const TRIGGER = { KEYWORD: 1, SPAM: 3, KEYWORD_PRESET: 4, MENTION_SPAM: 5 } as const;
const ACTION = { BLOCK: 1, ALERT: 2, TIMEOUT: 3 } as const;
const PRESET = { PROFANITY: 1, SEXUAL: 2, SLURS: 3 } as const;

/** Discord invite links in their usual forms. Discord uses Rust regex syntax. */
export const INVITE_PATTERN =
  "(?i)(?:discord(?:app)?\\.com/invite|discord\\.(?:gg|io|me|li)|dsc\\.gg)/[a-z0-9-]+";
export const LINK_PATTERN = "(?i)(?:https?://|www\\.)\\S+";

export type AutoModRule = {
  name: string;
  event_type: 1;
  trigger_type: number;
  trigger_metadata?: Record<string, unknown>;
  actions: { type: number; metadata?: Record<string, unknown> }[];
  enabled: boolean;
  exempt_roles: string[];
  exempt_channels: string[];
};

/** The rules the settings ask for. With AutoMod off, none (so ours get removed). */
export function desiredRules(config: BotConfig): AutoModRule[] {
  const a = config.automod;
  if (!a.enabled) return [];
  const alertTo = a.alertChannel ?? config.logs.channel ?? config.moderation.logChannel;
  const block = (message: string) => ({
    type: ACTION.BLOCK,
    metadata: { custom_message: message },
  });
  const alert = alertTo ? [{ type: ACTION.ALERT, metadata: { channel_id: alertTo } }] : [];
  const timeout =
    a.timeoutMinutes > 0
      ? [
          {
            type: ACTION.TIMEOUT,
            metadata: { duration_seconds: Math.min(2_419_200, a.timeoutMinutes * 60) },
          },
        ]
      : [];
  const base = {
    event_type: 1 as const,
    enabled: true,
    exempt_roles: a.exemptRoles,
    exempt_channels: a.exemptChannels,
  };
  const rules: AutoModRule[] = [];

  if (a.blockedWords.length) {
    rules.push({
      ...base,
      name: `${PREFIX}Blocked words`,
      trigger_type: TRIGGER.KEYWORD,
      trigger_metadata: { keyword_filter: [...new Set(a.blockedWords)].slice(0, 1000) },
      actions: [block("That message has a word this server doesn't allow."), ...alert, ...timeout],
    });
  }
  const patterns = [
    ...(a.blockInvites ? [INVITE_PATTERN] : []),
    ...(a.blockLinks ? [LINK_PATTERN] : []),
  ];
  if (patterns.length) {
    rules.push({
      ...base,
      name: `${PREFIX}Links`,
      trigger_type: TRIGGER.KEYWORD,
      trigger_metadata: {
        regex_patterns: patterns,
        // Allowed sites match anywhere in the link.
        allow_list: a.blockLinks ? a.allowedSites.map((s) => `*${s}*`).slice(0, 100) : [],
      },
      actions: [
        block(
          a.blockLinks
            ? "Links aren't allowed here."
            : "Invites to other servers aren't allowed here.",
        ),
        ...alert,
      ],
    });
  }
  const presets = [
    ...(a.profanity ? [PRESET.PROFANITY] : []),
    ...(a.sexual ? [PRESET.SEXUAL] : []),
    ...(a.slurs ? [PRESET.SLURS] : []),
  ];
  if (presets.length) {
    rules.push({
      ...base,
      name: `${PREFIX}Language filters`,
      trigger_type: TRIGGER.KEYWORD_PRESET,
      trigger_metadata: { presets },
      actions: [block("That message breaks the server's language rules."), ...alert],
    });
  }
  if (a.spam) {
    rules.push({
      ...base,
      name: `${PREFIX}Spam`,
      trigger_type: TRIGGER.SPAM,
      actions: [block("That looks like spam."), ...alert],
    });
  }
  if (a.mentionLimit > 0) {
    rules.push({
      ...base,
      name: `${PREFIX}Mass mentions`,
      trigger_type: TRIGGER.MENTION_SPAM,
      trigger_metadata: {
        mention_total_limit: a.mentionLimit,
        mention_raid_protection_enabled: true,
      },
      actions: [block("Too many mentions in one message."), ...alert, ...timeout],
    });
  }
  return rules;
}

export type ExistingRule = { id: string; name: string; trigger_type: number };

/** What to change to get from the server's rules to the wanted ones. */
export function planRules(existing: ExistingRule[], wanted: AutoModRule[]) {
  const ours = existing.filter((r) => r.name.startsWith(PREFIX));
  const create: AutoModRule[] = [];
  const update: { id: string; rule: AutoModRule }[] = [];
  for (const rule of wanted) {
    const match = ours.find((r) => r.name === rule.name && r.trigger_type === rule.trigger_type);
    if (match) update.push({ id: match.id, rule });
    else create.push(rule);
  }
  const keep = new Set(update.map((u) => u.id));
  const remove = ours.filter((r) => !keep.has(r.id)).map((r) => r.id);
  return { create, update, remove };
}
