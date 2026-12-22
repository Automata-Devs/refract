import type { User } from "../../src/lib/discord-bot/format";
import type { MediaAttachment, MediaEmbed, MediaSticker } from "../../src/lib/discord-bot/media";

/** The parts of Discord's objects the bot reads. Everything else Discord sends is ignored. */

export type { User };

export type Member = {
  user?: User;
  roles: string[];
  nick?: string | null;
  avatar?: string | null;
  banner?: string | null;
  joined_at?: string;
  premium_since?: string | null;
  communication_disabled_until?: string | null;
  /** Only in interactions: the member's permissions in that channel. */
  permissions?: string;
};

export type Overwrite = { id: string; type: 0 | 1; allow: string; deny: string };

export type Channel = {
  id: string;
  name?: string;
  type: number;
  parent_id?: string | null;
  position?: number;
  permission_overwrites?: Overwrite[];
  rate_limit_per_user?: number;
};

export type Role = {
  id: string;
  name: string;
  color: number;
  position: number;
  permissions: string;
  managed: boolean;
};

export type Attachment = MediaAttachment;

export type Message = {
  id: string;
  channel_id: string;
  guild_id?: string;
  author: User;
  member?: Member;
  content: string;
  attachments?: Attachment[];
  embeds?: MediaEmbed[];
  sticker_items?: MediaSticker[];
  timestamp: string;
  webhook_id?: string;
  type?: number;
};

export type Guild = {
  id: string;
  name: string;
  icon: string | null;
  owner_id: string;
  member_count?: number;
  premium_tier?: number;
  premium_subscription_count?: number;
  roles: Role[];
  channels?: Channel[];
  members?: Member[];
  unavailable?: boolean;
};

export type Option = {
  name: string;
  type: number;
  value?: string | number | boolean;
  options?: Option[];
  /** In autocomplete: the one being typed. */
  focused?: boolean;
};

export type Interaction = {
  id: string;
  type: number;
  token: string;
  application_id: string;
  guild_id?: string;
  channel_id?: string;
  channel?: Channel;
  member?: Member & { user: User; permissions: string };
  user?: User;
  app_permissions?: string;
  message?: { id: string; channel_id: string; embeds?: unknown[]; components?: unknown[] };
  data?: {
    name?: string;
    options?: Option[];
    custom_id?: string;
    component_type?: number;
    /** What was picked in a menu. */
    values?: string[];
    /** The person or message a right-click command was used on. */
    target_id?: string;
    components?: { components: { custom_id: string; value: string }[] }[];
    resolved?: {
      users?: Record<string, User>;
      members?: Record<string, Member>;
      channels?: Record<string, Channel>;
      roles?: Record<string, Role>;
      messages?: Record<string, Message>;
    };
  };
};

/** An answer to an interaction. */
export type Reply = { type: number; data?: unknown };

export const REPLY = {
  MESSAGE: 4,
  DEFERRED: 5,
  DEFERRED_UPDATE: 6,
  UPDATE: 7,
  AUTOCOMPLETE: 8,
  MODAL: 9,
} as const;

export const INTERACTION = {
  PING: 1,
  COMMAND: 2,
  COMPONENT: 3,
  AUTOCOMPLETE: 4,
  MODAL: 5,
} as const;
