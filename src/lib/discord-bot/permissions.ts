/** Discord permission bits we use, and who may act on whom. */

// BigInt() calls rather than literals: the site's TypeScript target predates them.
const bit = (n: number) => BigInt(1) << BigInt(n);
const ZERO = BigInt(0);

export const PERM = {
  KICK_MEMBERS: bit(1),
  BAN_MEMBERS: bit(2),
  ADMINISTRATOR: bit(3),
  MANAGE_CHANNELS: bit(4),
  MANAGE_GUILD: bit(5),
  ADD_REACTIONS: bit(6),
  VIEW_CHANNEL: bit(10),
  SEND_MESSAGES: bit(11),
  MANAGE_MESSAGES: bit(13),
  EMBED_LINKS: bit(14),
  ATTACH_FILES: bit(15),
  READ_MESSAGE_HISTORY: bit(16),
  MENTION_EVERYONE: bit(17),
  MANAGE_NICKNAMES: bit(27),
  MANAGE_ROLES: bit(28),
  MANAGE_WEBHOOKS: bit(29),
  CREATE_PUBLIC_THREADS: bit(35),
  SEND_MESSAGES_IN_THREADS: bit(38),
  MODERATE_MEMBERS: bit(40),
  SEND_POLLS: bit(49),
} as const;

export type PermName = keyof typeof PERM;

export const perms = (...names: PermName[]) =>
  names.reduce((sum, n) => sum | PERM[n], ZERO).toString();

export function hasPerm(bits: string | null | undefined, name: PermName) {
  if (!bits) return false;
  const b = BigInt(bits);
  return (b & PERM.ADMINISTRATOR) !== ZERO || (b & PERM[name]) !== ZERO;
}

/** Whether `bits` has everything in `needed` (another bit string). */
export function hasAll(bits: string | null | undefined, needed: string) {
  if (!bits) return false;
  const b = BigInt(bits);
  return (b & PERM.ADMINISTRATOR) !== ZERO || (b & BigInt(needed)) === BigInt(needed);
}

/** Permissions nobody should be able to give themselves from the role menu. */
const STAFF_BITS = BigInt(
  perms(
    "KICK_MEMBERS",
    "BAN_MEMBERS",
    "ADMINISTRATOR",
    "MANAGE_CHANNELS",
    "MANAGE_GUILD",
    "MANAGE_MESSAGES",
    "MENTION_EVERYONE",
    "MANAGE_NICKNAMES",
    "MANAGE_ROLES",
    "MANAGE_WEBHOOKS",
    "MODERATE_MEMBERS",
  ),
);
export const isStaffRole = (bits: string) => (BigInt(bits) & STAFF_BITS) !== ZERO;

/** What the bot needs in the server for everything to work. Used for the invite link. */
export const BOT_PERMISSIONS = perms(
  "KICK_MEMBERS",
  "BAN_MEMBERS",
  "MANAGE_CHANNELS",
  "MANAGE_GUILD",
  "ADD_REACTIONS",
  "VIEW_CHANNEL",
  "SEND_MESSAGES",
  "MANAGE_MESSAGES",
  "EMBED_LINKS",
  "ATTACH_FILES",
  "READ_MESSAGE_HISTORY",
  "MANAGE_NICKNAMES",
  "MANAGE_ROLES",
  "SEND_MESSAGES_IN_THREADS",
  "MODERATE_MEMBERS",
  "SEND_POLLS",
);

/** Missing permissions from `needed`, by name. */
export function missingPerms(bits: string | null, needed: PermName[]) {
  return needed.filter((n) => !hasPerm(bits, n));
}

/** The highest position among a member's roles (the @everyone role is 0). */
export function topPosition(roleIds: string[], positions: Map<string, number>) {
  return roleIds.reduce((top, id) => Math.max(top, positions.get(id) ?? 0), 0);
}

/**
 * Whether `actor` may moderate `target`: never yourself or the owner, and only people whose
 * highest role is below yours (the owner outranks everyone).
 */
export function outranks(
  actor: { id: string; roles: string[] },
  target: { id: string; roles: string[] },
  ownerId: string | null,
  positions: Map<string, number>,
): boolean {
  if (actor.id === target.id || target.id === ownerId) return false;
  if (actor.id === ownerId) return true;
  return topPosition(actor.roles, positions) > topPosition(target.roles, positions);
}
