import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("database", () => {
  it("has every table from the schema migrated", async () => {
    const { db } = await import("./index");
    const rows = await db().execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const tables = rows.rows.map((r) => r.table_name);
    for (const t of [
      "user",
      "session",
      "account",
      "verification",
      "rate_limit",
      "profile",
      "block",
      "event",
      "report",
      "audit_log",
    ]) {
      expect(tables).toContain(t);
    }
  });

  it("enforces case-insensitive unique profile slugs", async () => {
    const { db } = await import("./index");
    const rows = await db().execute<{ indexdef: string }>(
      sql`select indexdef from pg_indexes where indexname = 'profile_slug_idx'`,
    );
    expect(rows.rows[0]?.indexdef).toMatch(/UNIQUE.*lower\(slug\)/i);
  });
});
