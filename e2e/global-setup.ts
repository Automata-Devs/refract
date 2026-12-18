import { randomBytes } from "node:crypto";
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
  // Sign-up is invite-only during the closed beta. Each run makes its own short-lived code, so no
  // working code ever sits in the repository; workers read it from the environment.
  const code = `RFR-E2E-${randomBytes(6).toString("hex").toUpperCase()}`;
  await sql.query(
    `delete from invite where code like 'RFR-E2E-%' and created_at < now() - interval '1 day'`,
  );
  await sql.query(
    `insert into invite (code, note, max_uses, expires_at) values ($1, 'end-to-end tests', 10000, now() + interval '1 day')`,
    [code],
  );
  process.env.E2E_INVITE = code;
}
