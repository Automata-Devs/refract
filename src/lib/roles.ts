/**
 * Staff roles, stored in `user.role`. Admins run the admin console. The owner has every admin
 * power and can't be suspended, deleted, signed out or demoted from it; the owner role is only
 * given in the database, never from the console.
 */
export type Role = "owner" | "admin";

export const isStaff = (role: string | null | undefined): boolean =>
  role === "admin" || role === "owner";

export const isOwner = (role: string | null | undefined): boolean => role === "owner";
