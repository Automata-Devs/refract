import type { GuildDetails } from "../../src/lib/discord-bot/config";
import { isStaffRole } from "../../src/lib/discord-bot/permissions";
import type { Channel, Guild, Member, Role } from "./types";

/**
 * What the bot knows about its server, kept up to date from gateway events: roles (for who
 * outranks whom), channels (for the admin console's pickers and channel locks) and the members it
 * has seen (so a role change can be logged as what changed, not only what's there now).
 */
export class GuildCache {
  id: string;
  name: string;
  icon: string | null;
  ownerId: string;
  memberCount: number | null;
  boostTier: number;
  boosts: number;
  roles = new Map<string, Role>();
  channels = new Map<string, Channel>();
  members = new Map<string, { roles: string[]; nick: string | null; joined: string | null }>();

  constructor(g: Guild) {
    this.id = g.id;
    this.name = g.name;
    this.icon = g.icon;
    this.ownerId = g.owner_id;
    this.memberCount = g.member_count ?? null;
    this.boostTier = g.premium_tier ?? 0;
    this.boosts = g.premium_subscription_count ?? 0;
    for (const r of g.roles) this.roles.set(r.id, r);
    for (const c of g.channels ?? []) this.channels.set(c.id, c);
    for (const m of g.members ?? []) if (m.user) this.rememberMember(m.user.id, m);
  }

  update(g: Partial<Guild>) {
    if (g.name) this.name = g.name;
    if (g.icon !== undefined) this.icon = g.icon;
    if (g.owner_id) this.ownerId = g.owner_id;
    if (g.premium_tier !== undefined) this.boostTier = g.premium_tier;
    if (g.premium_subscription_count !== undefined) this.boosts = g.premium_subscription_count;
    if (g.roles) for (const r of g.roles) this.roles.set(r.id, r);
  }

  rememberMember(userId: string, m: Pick<Member, "roles" | "nick" | "joined_at">) {
    this.members.set(userId, {
      roles: m.roles,
      nick: m.nick ?? null,
      joined: m.joined_at ?? this.members.get(userId)?.joined ?? null,
    });
  }

  get positions() {
    return new Map([...this.roles.values()].map((r) => [r.id, r.position]));
  }

  /** A member's server-wide permissions: @everyone plus each of their roles. */
  permissionsOf(roleIds: string[], userId?: string) {
    if (userId && userId === this.ownerId) return (BigInt(1) << BigInt(3)).toString();
    let bits = BigInt(this.roles.get(this.id)?.permissions ?? "0");
    for (const id of roleIds) bits |= BigInt(this.roles.get(id)?.permissions ?? "0");
    return bits.toString();
  }

  roleName(id: string) {
    return this.roles.get(id)?.name ?? "deleted role";
  }

  details(): GuildDetails {
    return {
      id: this.id,
      name: this.name,
      icon: this.icon,
      memberCount: this.memberCount,
      channels: [...this.channels.values()]
        .filter((c) => [0, 4, 5, 15].includes(c.type))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((c) => ({
          id: c.id,
          name: c.name ?? c.id,
          type: c.type,
          parent: c.parent_id ?? null,
        })),
      roles: [...this.roles.values()]
        .filter((r) => r.id !== this.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => ({
          id: r.id,
          name: r.name,
          color: r.color,
          managed: r.managed,
          staff: isStaffRole(r.permissions),
        })),
    };
  }
}
