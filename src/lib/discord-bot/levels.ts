/** Leveling: XP for chatting, with a cooldown so spamming earns nothing extra. */

export const XP_COOLDOWN_MS = 60_000;
export const XP_MIN = 15;
export const XP_MAX = 25;

/** XP needed to go from `level` to the next one. Grows gently, so early levels come quickly. */
export const xpToNext = (level: number) => 5 * level * level + 50 * level + 100;

/** XP needed in total to reach `level` from zero. */
export function totalXpFor(level: number) {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpToNext(l);
  return total;
}

/** The level for a total, and how far into the next level it is. */
export function levelFor(total: number) {
  let level = 0;
  let rest = Math.max(0, Math.floor(total));
  while (rest >= xpToNext(level) && level < 1000) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, needed: xpToNext(level) };
}

export const rollXp = (random = Math.random) =>
  XP_MIN + Math.floor(random() * (XP_MAX - XP_MIN + 1));

/** A text progress bar for embeds: ▰▰▰▱▱▱▱▱▱▱. */
export function bar(into: number, needed: number, width = 12) {
  const filled = needed > 0 ? Math.min(width, Math.round((into / needed) * width)) : 0;
  return "▰".repeat(filled) + "▱".repeat(width - filled);
}

/**
 * The reward roles a member at `level` should have, and the ones to take away. Without stacking
 * only the highest reached reward is kept.
 */
export function rewardRoles(
  level: number,
  rewards: { level: number; role: string }[],
  stack: boolean,
): { keep: string[]; drop: string[] } {
  const reached = rewards.filter((r) => r.level <= level).sort((a, b) => a.level - b.level);
  const all = new Set(rewards.map((r) => r.role));
  const keep = stack ? reached.map((r) => r.role) : reached.slice(-1).map((r) => r.role);
  const keepSet = new Set(keep);
  return { keep: [...keepSet], drop: [...all].filter((r) => !keepSet.has(r)) };
}

/** Fills in a level-up message: {user}, {name}, {level}. */
export const levelMessage = (template: string, user: string, name: string, level: number) =>
  template
    .replaceAll("{user}", `<@${user}>`)
    .replaceAll("{name}", name)
    .replaceAll("{level}", String(level));
