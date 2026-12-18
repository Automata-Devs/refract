import { eq, inArray, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("closed beta invites and waitlist", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { auditLog, invite, user, waitlist } = await import("@/db/schema");
  const invites = await import("./invites");
  const run = Date.now().toString(36);
  const staffId = `test-inv-staff-${run}`;
  const emails = [`inv_a_${run}@example.test`, `inv_b_${run}@example.test`];
  const made: string[] = [];

  beforeAll(async () => {
    await db()
      .insert(user)
      .values({
        id: staffId,
        name: `inv_${run}`,
        email: `inv_staff_${run}@example.test`,
        username: `inv_${run}`,
        emailVerified: true,
        role: "admin",
      });
  });

  afterAll(async () => {
    await db().delete(waitlist).where(inArray(waitlist.email, emails));
    if (made.length) await db().delete(invite).where(inArray(invite.code, made));
    await db().delete(auditLog).where(eq(auditLog.actorId, staffId));
    await db().delete(user).where(eq(user.id, staffId));
  });

  const create = async (opts: Partial<{ maxUses: number; expiresInDays: number | null }> = {}) => {
    const codes = await invites.createInvites(staffId, {
      count: 1,
      maxUses: opts.maxUses ?? 1,
      note: "test",
      expiresInDays: opts.expiresInDays ?? null,
    });
    made.push(...codes);
    return codes[0]!;
  };

  it("makes readable codes", () => {
    const code = invites.generateCode();
    expect(code).toMatch(/^RFR-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(invites.normalizeCode(` ${code.toLowerCase()} `)).toBe(code);
    expect(invites.normalizeCode("<script>")).toBeNull();
    expect(invites.normalizeCode(undefined)).toBeNull();
  });

  it("uses up a code exactly maxUses times, even when racing", async () => {
    const code = await create({ maxUses: 2 });
    expect(await invites.inviteIsValid(code.toLowerCase())).toBe(true);
    const results = await Promise.all([1, 2, 3, 4].map(() => invites.consumeInvite(code)));
    expect(results.filter(Boolean)).toHaveLength(2);
    expect(await invites.inviteIsValid(code)).toBe(false);
    const [row] = await db().select().from(invite).where(eq(invite.code, code));
    expect(row?.uses).toBe(2);
    expect(invites.inviteStatus(row!)).toBe("used");
  });

  it("refuses revoked, expired and unknown codes", async () => {
    const revoked = await create();
    expect(await invites.revokeInvite(staffId, revoked)).toBe(true);
    expect(await invites.revokeInvite(staffId, revoked)).toBe(false);
    expect(await invites.consumeInvite(revoked)).toBe(false);

    const expired = await create({ expiresInDays: 1 });
    await db()
      .update(invite)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invite.code, expired));
    expect(await invites.consumeInvite(expired)).toBe(false);

    expect(await invites.consumeInvite("RFR-NOPE-NOPE")).toBe(false);
    expect(await invites.consumeInvite(null)).toBe(false);
  });

  it("keeps one waitlist entry per email, whatever the case", async () => {
    await invites.joinWaitlist({ email: emails[0]!.toUpperCase(), username: "nova" });
    await invites.joinWaitlist({ email: ` ${emails[0]} `, username: "other" });
    const rows = await db().select().from(waitlist).where(eq(waitlist.email, emails[0]!));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.username).toBe("nova");
  });

  it("sends a single-use invite from the waitlist", async () => {
    await invites.joinWaitlist({ email: emails[1]!, username: "" });
    const [entry] = await db().select().from(waitlist).where(eq(waitlist.email, emails[1]!));
    const sent = await invites.inviteFromWaitlist(staffId, entry!.id);
    expect(sent?.email).toBe(emails[1]);
    made.push(sent!.code);
    const [after] = await db().select().from(waitlist).where(eq(waitlist.id, entry!.id));
    expect(after?.inviteCode).toBe(sent!.code);
    expect(after?.invitedAt).toBeInstanceOf(Date);
    expect(await invites.consumeInvite(sent!.code)).toBe(true);
    expect(await invites.consumeInvite(sent!.code)).toBe(false);

    const { rows } = await invites.listWaitlist({ q: `inv_b_${run}`, filter: "invited", page: 0 });
    expect(rows.map((r) => r.id)).toEqual([entry!.id]);
    const waiting = await invites.listWaitlist({ q: `inv_b_${run}`, filter: "waiting", page: 0 });
    expect(waiting.total).toBe(0);

    expect(await invites.removeFromWaitlist(staffId, entry!.id)).toBe(true);
    expect(await invites.inviteFromWaitlist(staffId, entry!.id)).toBeNull();
  });

  it("lists codes with who made them and audits changes", async () => {
    const list = await invites.listInvites(500);
    const mine = list.filter((i) => made.includes(i.code));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((i) => i.creator === `inv_${run}`)).toBe(true);
    const logged = await db()
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(like(auditLog.action, "invite.%"));
    expect(logged.map((l) => l.action)).toEqual(
      expect.arrayContaining(["invite.create", "invite.revoke"]),
    );
  });
});
