import { rm } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

/** Clears rate-limit counters for local test traffic so runs don't throttle each other. */
export default async function globalSetup() {
  // The local KV stand-in also holds the per-IP report counter.
  await rm(".kv/cache", { recursive: true, force: true });
  if (!process.env.DATABASE_URL) return;
  const sql = neon(process.env.DATABASE_URL);
  // Locally there's no cf-connecting-ip header, so all test traffic shares the "no-trusted-ip" bucket.
  await sql.query(`delete from rate_limit where key like 'no-trusted-ip|%'`);
}
