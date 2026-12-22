/*
 * The bot's own emoji (drawn in design/discord-emoji, uploaded by worker/bot/emoji.ts). Until
 * they're uploaded the bot shows none. Discord doesn't show custom emoji in embed titles or
 * footers, so those have no emoji. ICONS records which ordinary emoji each one replaced.
 */

export const ICONS = {
  rf_check: "✅",
  rf_cross: "❌",
  rf_warning: "⚠️",
  rf_info: "ℹ️",
  rf_shield: "🛡️",
  rf_ban: "🔨",
  rf_kick: "👢",
  rf_timeout: "⏳",
  rf_lock: "🔒",
  rf_unlock: "🔓",
  rf_trash: "🗑️",
  rf_add: "➕",
  rf_remove: "➖",
  rf_join: "📥",
  rf_leave: "📤",
  rf_ticket: "🎫",
  rf_party: "🎉",
  rf_gift: "🎁",
  rf_alarm: "⏰",
  rf_bell: "🔔",
  rf_levelup: "⬆️",
  rf_first: "🥇",
  rf_second: "🥈",
  rf_third: "🥉",
} as const;

export type IconName = keyof typeof ICONS;

/** Discord's ids for the uploaded ones. One bot per Worker, so this is the bot's. */
const ids = new Map<IconName, string>();

export function setIconIds(next: Partial<Record<IconName, string>>) {
  ids.clear();
  for (const [name, id] of Object.entries(next)) if (id) ids.set(name as IconName, id);
}

/** How many of the bot's emoji have ids, for its console. */
export const iconCount = () => ids.size;

/**
 * For message text and embed descriptions and fields: the bot's own emoji, or nothing while it
 * isn't uploaded yet. Never an ordinary emoji.
 */
export const icon = (name: IconName) => {
  const id = ids.get(name);
  return id ? `<:${name}:${id}>` : "";
};

/** For a button's `emoji`: spread it in, so a button without an uploaded emoji just has none. */
export const buttonIcon = (name: IconName): { emoji?: { id: string; name: string } } => {
  const id = ids.get(name);
  return id ? { emoji: { id, name } } : {};
};
