import type { GrantedBadge, ProfileExtras, TeamBadge } from "@/lib/validation/details";
import type { Theme } from "@/lib/validation/theme";

export type ProfileViewBlock = {
  id: string;
  type: string;
  title: string;
  url: string | null;
  featured: boolean;
  data?: unknown;
};

export type ProfileViewData = {
  /** Absent in contexts without a saved profile id; disables live presence. */
  id?: string;
  slug: string;
  displayName: string;
  bio: string;
  theme: Theme;
  avatarKey: string | null;
  blocks: ProfileViewBlock[];
  extras?: ProfileExtras;
  /** Badges staff gave the page. */
  badges?: GrantedBadge[];
  /** Badges from the owner's Refract role. Public pages leave out ones the owner took off, so a
   * hidden role isn't sent to visitors. */
  team?: TeamBadge[];
  viewCount?: number;
  /** When the owner joined, for the Early supporter and anniversary badges. */
  joinedAt?: string;
  /** The owner has Refract Prism, for its badge. */
  premium?: boolean;
  /** The owner's account number, shown as "UID #12" unless they turned it off. */
  uid?: number;
  /** The owner's linked Discord user id, when they chose to show it. */
  discord?: string | null;
};

/** Marks what a part of the page is, so clicking it in the editor's preview opens its settings. */
export const editable = (preview: boolean, what: string) =>
  preview ? { "data-edit": what } : undefined;
