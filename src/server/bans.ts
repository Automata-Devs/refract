import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { user } from "@/db/schema";

/*
 * `user.banned` with `user.banExpires`: a timed ban is over once `banExpires` has passed, even
 * before anything clears the flag. Every check that hides banned accounts goes through these.
 */

/** SQL: the account isn't banned right now. */
export function notBanned(u: typeof user = user): SQL {
  return sql`(coalesce(${u.banned}, false) = false or (${u.banExpires} is not null and ${u.banExpires} < now()))`;
}

/** The same check for a row already loaded. */
export function bannedNow(u: { banned?: boolean | null; banExpires?: Date | string | null }) {
  if (!u.banned) return false;
  if (!u.banExpires) return true;
  return new Date(u.banExpires).getTime() > Date.now();
}
