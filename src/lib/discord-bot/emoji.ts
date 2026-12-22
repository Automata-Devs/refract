/*
 * The bot's own emoji (drawn in design/discord-emoji, uploaded by worker/bot/emoji.ts). Until
 * they're uploaded, and anywhere Discord doesn't show custom emoji (embed titles, footers), the
 * ordinary emoji stands in.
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

/** For message text and embed descriptions and fields. */
export const icon = (name: IconName) => {
  const id = ids.get(name);
  return id ? `<:${name}:${id}>` : ICONS[name];
};

/** For a button's `emoji`. */
export const buttonIcon = (name: IconName) => {
  const id = ids.get(name);
  return id ? { id, name } : { name: ICONS[name] };
};
