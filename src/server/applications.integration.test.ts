import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

/** Verification and staff applications: who may apply, what a decision does, and clean-up. */
describe.skipIf(!hasDb)("applications", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { application, profile, report, user } = await import("@/db/schema");
  const profiles = await import("./profiles");
  const apps = await import("./applications");
  const moderation = await import("./moderation");
  const { exportUserData } = await import("./export");
  const run = Date.now().toString(36);
  const old = new Date(Date.now() - 30 * 86_400_000);
  const people = {
    alice: { id: `test-app-a-${run}`, username: `appa_${run}`, role: null, createdAt: old },
    newbie: { id: `test-app-n-${run}`, username: `appn_${run}`, role: null, createdAt: new Date() },
    admin: { id: `test-app-d-${run}`, username: `appd_${run}`, role: "admin", createdAt: old },
    mod: { id: `test-app-m-${run}`, username: `appm_${run}`, role: "moderator", createdAt: old },
    helper: { id: `test-app-s-${run}`, username: `apps_${run}`, role: "support", createdAt: old },
  };
  const ids = Object.values(people).map((p) => p.id);
  const { alice, newbie, admin, mod, helper } = people;
  const reports: string[] = [];
  let pageId = "";

  const verified = (over: Record<string, unknown> = {}) => ({
    profileId: pageId,
    category: "developer",
    basis: "followers",
    accounts: ["https://example.com/@alice"],
    followers: "25000",
    linkInBio: true,
    ...over,
  });
  const staff = {
    position: "support",
    adult: true,
    timezone: "Europe/Amsterdam",
    hours: "6",
    languages: "English, Dutch",
    experience: "Two years answering tickets for a game community.",
    why: "I use Refract every day and like helping people get their pages working well.",
    scenario: "Ask for the account email, check it, then explain the reset flow.",
    confidential: true,
  };
  const pdf = (name = "kvk.pdf") =>
    new File([new TextEncoder().encode("%PDF-1.4\n% test document\n")], name, {
      type: "application/pdf",
    });

  beforeAll(async () => {
    await db()
      .insert(user)
      .values(
        Object.values(people).map((p) => ({
          id: p.id,
          name: p.username,
          email: `${p.username}@example.test`,
          username: p.username,
          emailVerified: true,
          role: p.role,
          createdAt: p.createdAt,
        })),
      );
    await profiles.createProfileForUser({
      userId: alice.id,
      username: alice.username,
      displayName: "Alice",
    });
    const [p] = await db()
      .update(profile)
      .set({ published: true })
      .where(eq(profile.userId, alice.id))
      .returning({ id: profile.id });
    pageId = p!.id;
  });

  afterAll(async () => {
    await apps.deleteApplicationFiles(alice.id);
    if (reports.length) await db().delete(report).where(inArray(report.id, reports));
    await db().delete(user).where(inArray(user.id, ids));
  });

  it("only opens badge forms for someone with a live page, and staff after a week", async () => {
    const a = await apps.applicantView(alice.id);
    expect(a.eligibility.verified).toMatchObject({ open: true, pages: [{ id: pageId }] });
    expect(a.eligibility.staff.open).toBe(true);
    const n = await apps.applicantView(newbie.id);
    expect(n.eligibility.verified).toMatchObject({ open: false, reason: /Publish your page/ });
    expect(n.eligibility.staff).toMatchObject({ open: false, reason: /7 days old/ });
    const m = await apps.applicantView(mod.id);
    expect(m.eligibility.staff).toMatchObject({ open: false, reason: /already on the team/ });
  });

  it("checks the answers, the page and the files", async () => {
    const few = await apps.submitApplication(
      alice.id,
      "verified",
      verified({ followers: 900 }),
      [],
    );
    expect(few).toMatchObject({ ok: false, fields: { followers: /10,000/ } });
    // Being well known needs a description or a link to coverage.
    const vague = await apps.submitApplication(
      alice.id,
      "verified",
      verified({ basis: "notable", followers: 0 }),
      [],
    );
    expect(vague).toMatchObject({ ok: false, fields: { notability: expect.any(String) } });
    const theirs = await apps.submitApplication(
      newbie.id,
      "verified",
      verified({ profileId: pageId }),
      [],
    );
    expect(theirs.ok).toBe(false);
    expect(await apps.submitApplication(alice.id, "verified", verified(), [pdf()])).toMatchObject({
      ok: false,
      error: /no files/,
    });
    const org = {
      profileId: pageId,
      orgName: "Alice Labs",
      orgType: "company",
      website: "https://alice.example",
      country: "Netherlands",
      role: "Founder",
      basis: "documents",
      authority: true,
    };
    expect(await apps.submitApplication(alice.id, "verifiedorg", org, [])).toMatchObject({
      ok: false,
      fields: { files: expect.any(String) },
    });
    const fake = new File([new TextEncoder().encode("<html>not a pdf")], "x.pdf");
    expect(await apps.submitApplication(alice.id, "verifiedorg", org, [fake])).toMatchObject({
      ok: false,
      fields: { files: expect.any(String) },
    });
  });

  let orgId = "";
  let docKey = "";

  it("takes one pending application per kind and keeps documents private", async () => {
    const org = {
      profileId: pageId,
      orgName: "Alice Labs",
      orgType: "company",
      website: "https://alice.example",
      country: "Netherlands",
      role: "Founder",
      basis: "documents",
      authority: true,
    };
    const sent = await apps.submitApplication(alice.id, "verifiedorg", org, [pdf()]);
    expect(sent.ok).toBe(true);
    orgId = sent.ok ? sent.id : "";
    const again = await apps.applicantView(alice.id);
    expect(again.eligibility.verifiedorg).toMatchObject({ open: false, reason: /being reviewed/ });
    expect(await apps.submitApplication(alice.id, "verifiedorg", org, [pdf()])).toMatchObject({
      ok: false,
    });

    const [row] = await db().select().from(application).where(eq(application.id, orgId));
    expect(row!.files).toHaveLength(1);
    docKey = row!.files[0]!.key;
    expect(docKey).toMatch(/^doc-[0-9a-f-]{36}\.pdf$/);
    const file = await apps.applicationFile(docKey);
    expect(file?.meta).toMatchObject({ name: "kvk.pdf", type: "application/pdf" });
    expect(await apps.applicationFile("doc-00000000-0000-0000-0000-000000000000.pdf")).toBeNull();
    expect(await apps.applicationFile("../avatar.png")).toBeNull();

    const listed = await apps.listApplications("pending", "verifiedorg");
    expect(listed.find((a) => a.id === orgId)).toMatchObject({ username: alice.username });
    expect(await apps.pendingApplicationCount()).toBeGreaterThan(0);
  });

  it("only lets another admin decide, and a rejection needs a reason", async () => {
    expect(
      await apps.decideApplication(mod, { id: orgId, approve: true, decision: "" }),
    ).toMatchObject({ ok: false, error: /Only admins/ });
    expect(
      await apps.decideApplication(admin, { id: orgId, approve: false, decision: "no" }),
    ).toMatchObject({ ok: false, error: /10 characters/ });
  });

  it("approving puts the badge on the page and emails them", async () => {
    expect(await apps.decideApplication(admin, { id: orgId, approve: true, decision: "" })).toEqual(
      { ok: true },
    );
    const [p] = await db()
      .select({ badges: profile.badges })
      .from(profile)
      .where(eq(profile.id, pageId));
    expect(p!.badges).toContain("verifiedorg");
    expect(
      await apps.decideApplication(admin, { id: orgId, approve: false, decision: "changed mind" }),
    ).toMatchObject({ ok: false, error: /already decided/ });
    const view = await apps.applicantView(alice.id);
    expect(view.eligibility.verifiedorg).toMatchObject({ open: false, reason: /already have/ });
  });

  it("only the applicant can withdraw, and then they can apply again", async () => {
    // A second kind, so the badge above doesn't block it.
    const sent = await apps.submitApplication(alice.id, "verified", verified(), []);
    expect(sent.ok).toBe(true);
    const id = sent.ok ? sent.id : "";
    await expect(apps.withdrawApplication(newbie.id, id)).rejects.toThrow(/no pending/);
    await apps.withdrawApplication(alice.id, id);
    const [row] = await db().select().from(application).where(eq(application.id, id));
    expect(row!.status).toBe("withdrawn");
    expect((await apps.applicantView(alice.id)).eligibility.verified.open).toBe(true);
  });

  it("rejecting a staff application blocks a new one for 30 days", async () => {
    const sent = await apps.submitApplication(alice.id, "staff", staff, []);
    expect(sent.ok).toBe(true);
    const id = sent.ok ? sent.id : "";
    expect(await apps.decideApplication(alice, { id, approve: true, decision: "" })).toMatchObject({
      ok: false,
    });
    expect(
      await apps.decideApplication(admin, {
        id,
        approve: false,
        decision: "We have enough support staff right now.",
      }),
    ).toEqual({ ok: true });
    const view = await apps.applicantView(alice.id);
    expect(view.eligibility.staff).toMatchObject({ open: false, reason: /apply again on/ });
    expect(view.applications.find((a) => a.id === id)).toMatchObject({
      status: "rejected",
      decision: "We have enough support staff right now.",
    });
  });

  it("approving a staff application gives the role", async () => {
    await db()
      .update(application)
      .set({ decidedAt: new Date(Date.now() - 31 * 86_400_000) })
      .where(eq(application.userId, alice.id));
    const sent = await apps.submitApplication(alice.id, "staff", staff, []);
    expect(sent.ok).toBe(true);
    const id = sent.ok ? sent.id : "";
    expect(
      await apps.decideApplication(admin, { id, approve: true, decision: "Welcome!" }),
    ).toEqual({ ok: true });
    const [u] = await db().select({ role: user.role }).from(user).where(eq(user.id, alice.id));
    expect(u!.role).toBe("support");
    await db().update(user).set({ role: null }).where(eq(user.id, alice.id));
  });

  it("exports applications without document keys", async () => {
    const data = await exportUserData(alice.id);
    const org = data.applications.find((a) => a.kind === "verifiedorg");
    expect(org?.files).toEqual([
      { name: "kvk.pdf", type: "application/pdf", size: expect.any(Number) },
    ]);
    expect(JSON.stringify(data.applications)).not.toContain(docKey);
  });

  it("deletes documents 30 days after the decision", async () => {
    await db()
      .update(application)
      .set({ decidedAt: new Date(Date.now() - 31 * 86_400_000) })
      .where(eq(application.id, orgId));
    await apps.purgeApplications();
    const [row] = await db().select().from(application).where(eq(application.id, orgId));
    expect(row!.files).toEqual([]);
    expect(await apps.applicationFile(docKey)).toBeNull();
  });

  it("support staff can only close contact messages", async () => {
    const contact = await moderation.createReport({
      reason: "other",
      profile: "",
      link: "",
      details: "How do I change my username?",
      email: "someone@example.test",
    });
    const page = await moderation.createReport({
      reason: "spam",
      profile: alice.username,
      link: "",
      details: "This page is spam.",
      email: "",
    });
    reports.push(contact, page);
    const mine = await moderation.listReports("open", { contactOnly: true });
    expect(mine.map((r) => r.id)).toContain(contact);
    expect(mine.map((r) => r.id)).not.toContain(page);

    expect(
      await moderation.decide(
        helper.id,
        { reportId: page, action: "dismiss", decision: "" },
        { supportOnly: true },
      ),
    ).toMatchObject({ ok: false, error: /contact messages/ });
    expect(
      await moderation.decide(
        helper.id,
        { reportId: contact, action: "suspend_page", decision: "" },
        { supportOnly: true },
      ),
    ).toMatchObject({ ok: false });
    expect(
      await moderation.decide(
        helper.id,
        { reportId: contact, action: "dismiss", decision: "Answered by email." },
        { supportOnly: true },
      ),
    ).toMatchObject({ ok: true });
  });
});
