import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { env } from "@/lib/env";
import * as schema from "./schema";

/**
 * HTTP driver: stateless, so it works across Worker requests without a connection pool.
 * Use `db.batch([...])` when several writes must succeed or fail together.
 */
function create() {
  return drizzle({ client: neon(env().DATABASE_URL), schema, casing: "snake_case" });
}

let instance: ReturnType<typeof create> | undefined;

export function db() {
  return (instance ??= create());
}

export { schema };
