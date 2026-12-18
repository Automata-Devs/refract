import "server-only";
import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { application, profile, user } from "@/db/schema";
import { isAdmin, isStaff, roleLabel } from "@/lib/roles";
import {
  APPLICATION_LABELS,
  DOC_KEY,
  DOC_MAX_BYTES,
  DOC_MAX_FILES,
  DOC_TYPES,
  FILE_KEEP_DAYS,
  REAPPLY_DAYS,
  SCHEMAS,
  STAFF_POSITIONS,
  sniffDoc,
  type ApplicationKind,
  type StaffPosition,
} from "@/lib/validation/applications";
import { readBadges } from "@/lib/validation/details";
import { site } from "@/config/site";
import { setRole } from "./admin";
import { audit } from "./audit";
import { escapeHtml, layout } from "./auth-emails";
import { sendEmail } from "./email";
import { kv } from "./kv";

export class ApplicationError extends Error {}

/** Staff applications open once an account is this old, so the team knows a little about you. */
export const STAFF_MIN_ACCOUNT_DAYS = 7;
const DAY = 86_400_000;

type Row = typeof application.$inferSelect;
export type ApplicationFile = Row["files"][number];

const BADGE_OF = { verified: "verified", verifiedorg: "verifiedorg" } as const;

// ---------------------------------------------------------------------------------------------
// What someone can apply for

export type PageChoice = { id: string; slug: string; displayName: string };

export type Eligibility = {
  open: boolean;
  /** Why it's closed, in a sentence. */
  reason?: string;
  /** Pages a badge could go on (badge kinds only). */
  pages: PageChoice[];
};

/** Everything the applicant's dashboard shows: their applications and what's open to them. */
export async function applicantView(userId: string) {
  const [[u], pages, mine] = await Promise.all([
    db()
      .select({ role: user.role, createdAt: user.createdAt })
      .from(user)
      .where(eq(user.id, userId)),
    db()
      .select({
        id: profile.id,
        slug: profile.slug,
        displayName: profile.displayName,
        published: profile.published,
        suspendedAt: profile.suspendedAt,
        badges: profile.badges,
      })
      .from(profile)
      .where(eq(profile.userId, userId))
      .orderBy(profile.createdAt),
    myApplications(userId),
  ]);
  const now = Date.now();
  const eligibility = {} as Record<ApplicationKind, Eligibility>;
  for (const kind of ["verified", "verifiedorg", "staff"] as const) {
    const pending = mine.find((a) => a.kind === kind && a.status === "pending");
    const rejected = mine.find(
      (a) =>
        a.kind === kind &&
        a.status === "rejected" &&
        a.decidedAt &&
        now - a.decidedAt.getTime() < REAPPLY_DAYS * DAY,
    );
    const pagesFor =
      kind === "staff"
        ? []
        : pages
            .filter((p) => p.published && !p.suspendedAt)
            .filter((p) => !readBadges(p.badges).includes(BADGE_OF[kind]))
            .map(({ id, slug, displayName }) => ({ id, slug, displayName }));
    let reason: string | undefined;
    if (pending) reason = "Your application is being reviewed.";
    else if (rejected)
      reason = `You can apply again on ${new Date(
        rejected.decidedAt!.getTime() + REAPPLY_DAYS * DAY,
      ).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}.`;
    else if (kind === "staff" && isStaff(u?.role))
      reason = `You're already on the team (${roleLabel(u?.role)}).`;
    else if (kind === "staff" && u && now - u.createdAt.getTime() < STAFF_MIN_ACCOUNT_DAYS * DAY)
      reason = `Staff applications open once your account is ${STAFF_MIN_ACCOUNT_DAYS} days old.`;
    else if (kind !== "staff" && pagesFor.length === 0)
      reason = pages.some((p) => readBadges(p.badges).includes(BADGE_OF[kind]))
        ? "Your pages already have this badge."
        : "Publish your page first: the badge goes on a live page.";
    eligibility[kind] = { open: !reason, reason, pages: pagesFor };
  }
  return { applications: mine, eligibility };
}

export async function myApplications(userId: string) {
  return db()
    .select({
      id: application.id,
      kind: application.kind,
      position: application.position,
      status: application.status,
      decision: application.decision,
      decidedAt: application.decidedAt,
      createdAt: application.createdAt,
      slug: profile.slug,
    })
    .from(application)
    .leftJoin(profile, eq(profile.id, application.profileId))
    .where(eq(application.userId, userId))
    .orderBy(desc(application.createdAt))
    .limit(30);
}

// ---------------------------------------------------------------------------------------------
// Applying

const store = () => kv("MEDIA");

/** Checks and stores uploaded documents under private keys. Returns what to record. */
async function storeFiles(files: File[]): Promise<ApplicationFile[]> {
  if (files.length > DOC_MAX_FILES)
    throw new ApplicationError(`Upload ${DOC_MAX_FILES} files at most.`);
  const checked = await Promise.all(
    files.map(async (f) => {
      if (f.size === 0) throw new ApplicationError(`${f.name} is empty.`);
      if (f.size > DOC_MAX_BYTES)
        throw new ApplicationError(`${f.name} is over ${DOC_MAX_BYTES >> 20} MB.`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const format = sniffDoc(bytes);
      if (!format) throw new ApplicationError(`${f.name} isn't a PDF, PNG, JPG or WebP file.`);
      const name = f.name.replace(/[^\w.\- ()]/g, "_").slice(0, 80) || `document.${format}`;
      return { bytes, format, name };
    }),
  );
  const out: ApplicationFile[] = [];
  for (const c of checked) {
    const key = `doc-${crypto.randomUUID()}.${c.format}`;
    await (await store()).put(key, c.bytes);
    out.push({ key, name: c.name, type: DOC_TYPES[c.format], size: c.bytes.length });
  }
  return out;
}

async function deleteFiles(files: ApplicationFile[]) {
  await Promise.all(
    files
      .filter((f) => DOC_KEY.test(f.key))
      .map(async (f) => (await store()).delete(f.key).catch(() => undefined)),
  );
}

export async function submitApplication(
  userId: string,
  kind: ApplicationKind,
  rawAnswers: unknown,
  files: File[],
): Promise<
  { ok: true; id: string } | { ok: false; error: string; fields?: Record<string, string> }
> {
  const parsed = SCHEMAS[kind].safeParse(rawAnswers);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, error: Object.values(fields)[0] ?? "Please check the form", fields };
  }
  const answers = parsed.data;
  const { eligibility } = await applicantView(userId);
  const e = eligibility[kind];
  if (!e.open) return { ok: false, error: e.reason ?? "You can't apply for this right now." };

  let profileId: string | null = null;
  if ("profileId" in answers) {
    if (!e.pages.some((p) => p.id === answers.profileId))
      return {
        ok: false,
        error: "Choose one of your live pages.",
        fields: { profileId: "Choose a page" },
      };
    profileId = answers.profileId;
  }
  if (
    kind === "verifiedorg" &&
    "basis" in answers &&
    answers.basis === "documents" &&
    !files.length
  )
    return {
      ok: false,
      error: "Upload at least one document, or choose the other way to show who you are.",
      fields: { files: "Upload at least one document" },
    };
  if (kind !== "verifiedorg" && files.length)
    return { ok: false, error: "This form takes no files." };

  let stored: ApplicationFile[] = [];
  try {
    stored = await storeFiles(files);
  } catch (err) {
    if (err instanceof ApplicationError)
      return { ok: false, error: err.message, fields: { files: err.message } };
    throw err;
  }
  const [row] = await db()
    .insert(application)
    .values({
      userId,
      kind,
      profileId,
      position: kind === "staff" ? (answers as { position: StaffPosition }).position : null,
      answers,
      files: stored,
    })
    .onConflictDoNothing()
    .returning({ id: application.id });
  if (!row) {
    await deleteFiles(stored);
    return { ok: false, error: "You already have an application waiting for review." };
  }
  await audit(userId, "application.submit", { type: "application", id: row.id }, { kind });
  return { ok: true, id: row.id };
}

/** Takes back a pending application. Its documents go straight away. */
export async function withdrawApplication(userId: string, id: string) {
  const [row] = await db()
    .select({ files: application.files })
    .from(application)
    .where(
      and(
        eq(application.id, id),
        eq(application.userId, userId),
        eq(application.status, "pending"),
      ),
    );
  if (!row) throw new ApplicationError("There's no pending application to withdraw.");
  await db()
    .update(application)
    .set({ status: "withdrawn", decidedAt: new Date(), files: [] })
    .where(and(eq(application.id, id), eq(application.status, "pending")));
  await deleteFiles(row.files);
}

// ---------------------------------------------------------------------------------------------
// Reviewing (admins)

export async function listApplications(status: "pending" | "decided", kind?: ApplicationKind) {
  return db()
    .select({
      id: application.id,
      kind: application.kind,
      position: application.position,
      status: application.status,
      answers: application.answers,
      files: application.files,
      decision: application.decision,
      decidedAt: application.decidedAt,
      createdAt: application.createdAt,
      userId: application.userId,
      username: user.username,
      email: user.email,
      role: user.role,
      joinedAt: user.createdAt,
      profileId: application.profileId,
      slug: profile.slug,
      displayName: profile.displayName,
      badges: profile.badges,
      decider: sql<
        string | null
      >`(select username from "user" d where d.id = ${application.decidedBy})`,
    })
    .from(application)
    .innerJoin(user, eq(user.id, application.userId))
    .leftJoin(profile, eq(profile.id, application.profileId))
    .where(
      and(
        status === "pending"
          ? eq(application.status, "pending")
          : inArray(application.status, ["approved", "rejected"]),
        kind ? eq(application.kind, kind) : undefined,
      ),
    )
    .orderBy(status === "pending" ? application.createdAt : desc(application.decidedAt))
    .limit(100);
}

export async function pendingApplicationCount() {
  const [row] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(application)
    .where(eq(application.status, "pending"));
  return row?.n ?? 0;
}

type Actor = { id: string; role?: string | null };

/**
 * Approves or rejects. Approving gives the badge (on the page applied with) or the role. The
 * applicant is emailed either way; a rejection must say why.
 */
export async function decideApplication(
  actor: Actor,
  input: { id: string; approve: boolean; decision: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAdmin(actor.role)) return { ok: false, error: "Only admins can decide applications." };
  if (!input.approve && input.decision.length < 10)
    return { ok: false, error: "Tell them why in at least 10 characters. They'll read it." };
  const [a] = await db()
    .select({
      id: application.id,
      userId: application.userId,
      kind: application.kind,
      position: application.position,
      status: application.status,
      profileId: application.profileId,
      email: user.email,
    })
    .from(application)
    .innerJoin(user, eq(user.id, application.userId))
    .where(eq(application.id, input.id));
  if (!a) return { ok: false, error: "Application not found." };
  if (a.status !== "pending") return { ok: false, error: "This application was already decided." };
  if (a.userId === actor.id)
    return { ok: false, error: "Someone else has to decide your own application." };

  let slug: string | null = null;
  if (input.approve) {
    if (a.kind === "staff") {
      const res = await setRole(actor, a.userId, a.position ?? "support");
      if (!res.ok) return res;
    } else {
      const [p] = await db()
        .select({ slug: profile.slug, badges: profile.badges })
        .from(profile)
        .where(eq(profile.id, a.profileId ?? ""));
      if (!p)
        return {
          ok: false,
          error: "The page was deleted, so there's nothing to put the badge on.",
        };
      const badge = BADGE_OF[a.kind];
      await db()
        .update(profile)
        .set({ badges: [...new Set([...readBadges(p.badges), badge])] })
        .where(eq(profile.id, a.profileId!));
      slug = p.slug;
    }
  }
  const [done] = await db()
    .update(application)
    .set({
      status: input.approve ? "approved" : "rejected",
      decision: input.decision,
      decidedBy: actor.id,
      decidedAt: new Date(),
    })
    .where(and(eq(application.id, a.id), eq(application.status, "pending")))
    .returning({ id: application.id });
  if (!done) return { ok: false, error: "This application was already decided." };
  await audit(
    actor.id,
    input.approve ? "application.approve" : "application.reject",
    { type: "application", id: a.id },
    { kind: a.kind, position: a.position, userId: a.userId },
  );
  await sendEmail({
    to: a.email,
    ...decisionEmail(a.kind, a.position, input.approve, input.decision, slug),
  }).catch((e) => console.error("application email", e));
  return { ok: true };
}

function decisionEmail(
  kind: ApplicationKind,
  position: StaffPosition | null,
  approved: boolean,
  note: string,
  slug: string | null,
) {
  const what =
    kind === "staff"
      ? `${STAFF_POSITIONS[position ?? "support"].label} at ${site.name}`
      : `the ${APPLICATION_LABELS[kind]} badge`;
  const said = note ? `<br><br>From the team: “${escapeHtml(note)}”` : "";
  const title = approved
    ? kind === "staff"
      ? `Welcome to the ${site.name} team`
      : `You're ${kind === "verified" ? "verified" : "a verified organization"}`
    : "About your application";
  const body = approved
    ? kind === "staff"
      ? `Your application for ${what} was accepted. Sign in again and you'll find the admin console in your dashboard.${said}`
      : `Your application for ${what} was approved. It's on /${escapeHtml(slug ?? "")} now.${said}`
    : `Your application for ${what} wasn't approved this time.${said}<br><br>You can apply again after ${REAPPLY_DAYS} days.`;
  return {
    subject: approved ? title : `Your ${site.name} application`,
    ...layout(
      title,
      body,
      approved && kind === "staff" ? "Open the dashboard" : "See your applications",
      `${site.url}/dashboard/apply`,
      `You're getting this because you applied on ${site.name}.`,
    ),
  };
}

/** A document, for an admin. Only keys recorded on an application are served. */
export async function applicationFile(key: string) {
  if (!DOC_KEY.test(key)) return null;
  const [row] = await db()
    .select({ files: application.files })
    .from(application)
    .where(sql`${application.files} @> ${JSON.stringify([{ key }])}::jsonb`)
    .limit(1);
  const meta = row?.files.find((f) => f.key === key);
  if (!meta) return null;
  const body = await (await store()).get(key, "arrayBuffer");
  return body ? { body, meta } : null;
}

// ---------------------------------------------------------------------------------------------
// Clean-up

/** Before an account is deleted: its documents live outside Postgres. */
export async function deleteApplicationFiles(userId: string) {
  const rows = await db()
    .select({ files: application.files })
    .from(application)
    .where(eq(application.userId, userId));
  await deleteFiles(rows.flatMap((r) => r.files));
}

/**
 * Documents go {FILE_KEEP_DAYS} days after a decision; decided applications after 12 months.
 * Runs with the other retention jobs.
 */
export async function purgeApplications() {
  const old = await db()
    .select({ id: application.id, files: application.files })
    .from(application)
    .where(
      and(
        ne(application.status, "pending"),
        lt(application.decidedAt, new Date(Date.now() - FILE_KEEP_DAYS * DAY)),
        sql`jsonb_array_length(${application.files}) > 0`,
      ),
    )
    .limit(200);
  if (old.length) {
    await deleteFiles(old.flatMap((r) => r.files));
    await db()
      .update(application)
      .set({ files: [] })
      .where(
        inArray(
          application.id,
          old.map((r) => r.id),
        ),
      );
  }
  await db()
    .delete(application)
    .where(
      and(
        ne(application.status, "pending"),
        or(
          isNull(application.decidedAt),
          lt(application.decidedAt, new Date(Date.now() - 365 * DAY)),
        ),
        sql`jsonb_array_length(${application.files}) = 0`,
      ),
    );
}
