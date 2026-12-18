import type { TeamBadge } from "@/lib/validation/details";

/**
 * Staff roles, stored in `user.role` (null for everyone else).
 *
 * - owner: everything an admin can do. Can't be suspended, deleted, signed out or demoted from the
 *   console, and is the only one who can give or take away the admin role. Only set in the database.
 * - admin: the whole admin console, including roles, badges, deleting accounts and the audit log.
 * - moderator: handles reports and moderates regular accounts, pages, links and media.
 * - support: answers contact messages. Sees only those in the admin console and can't moderate.
 */
export type Role = "owner" | "admin" | "moderator" | "support";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  moderator: "Moderator",
  support: "Support",
};

export const asRole = (role: string | null | undefined): Role | null =>
  role === "owner" || role === "admin" || role === "moderator" || role === "support" ? role : null;

/** "Owner", "Admin", "Moderator", or null for everyone else. */
export const roleLabel = (role: string | null | undefined): string | null => {
  const r = asRole(role);
  return r ? ROLE_LABELS[r] : null;
};

/** Can open the admin console. */
export const isStaff = (role: string | null | undefined): boolean => asRole(role) !== null;

/** Can moderate: reports, accounts, pages, links and media. Everyone on staff except support. */
export const isModerator = (role: string | null | undefined): boolean =>
  role === "moderator" || isAdmin(role);

/** Has the admin powers: roles, badges, deleting accounts, the audit log. */
export const isAdmin = (role: string | null | undefined): boolean =>
  role === "admin" || role === "owner";

export const isOwner = (role: string | null | undefined): boolean => role === "owner";

/** The badges a role brings with it. They come and go with the role and are never stored. */
export function roleBadges(role: string | null | undefined): TeamBadge[] {
  switch (asRole(role)) {
    case "owner":
      return ["founder", "staff"];
    case "admin":
      return ["staff", "admin"];
    case "moderator":
      return ["staff", "moderator"];
    case "support":
      return ["staff", "support"];
    default:
      return [];
  }
}
