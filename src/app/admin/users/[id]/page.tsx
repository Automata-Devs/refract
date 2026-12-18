import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Glass } from "@/components/ui/glass";
import { REPORT_REASONS } from "@/lib/validation/report";
import { isOwner, isStaff } from "@/lib/roles";
import { getUserDetail } from "@/server/admin";
import { requireAdmin } from "@/server/session";
import {
  addNote,
  banUser,
  deleteUser,
  revokeSessions,
  setRole,
  suspendPage,
  unbanUser,
  verifyEmail,
  restoreReportedPage,
} from "../../actions";
import { BadgeForm, ConfirmAction } from "../../forms";
import { ago, dateTime, num, Pill } from "../../ui";

export const metadata: Metadata = { title: "User" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-ink-400">{label}</dt>
      <dd className="min-w-0 break-words text-ink-100">{children}</dd>
    </div>
  );
}

function describe(action: string, metadata: Record<string, unknown>) {
  const reason = (metadata.reason ?? metadata.note) as string | undefined;
  return reason ? `${action}: ${reason}` : action;
}

export default async function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  const me = await requireAdmin();
  const { id } = await params;
  const d = await getUserDetail(decodeURIComponent(id));
  if (!d) notFound();
  const u = d.user;
  const self = u.id === me.id;
  const owner = isOwner(u.role);
  const otherAdmin = isStaff(u.role) && !self;
  const protectedTarget = self || otherAdmin;
  const notes = d.history.filter((h) => h.action === "admin.note");
  const history = d.history.filter((h) => h.action !== "admin.note");

  return (
    <>
      <div>
        <Link href="/admin/users" className="text-sm text-ink-400 hover:text-ink-100">
          ← Users
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl tracking-tight sm:text-4xl">@{u.username ?? "–"}</h1>
          {owner ? (
            <Pill tone="accent">Owner</Pill>
          ) : isStaff(u.role) ? (
            <Pill tone="accent">Admin</Pill>
          ) : null}
          {u.banned ? <Pill tone="bad">Suspended</Pill> : null}
          {!u.emailVerified ? <Pill tone="warn">Unverified</Pill> : null}
          {self ? <Pill>You</Pill> : null}
        </div>
        <p className="mt-1 text-sm text-ink-400">{u.name}</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-5">
          <Glass as="section" aria-labelledby="account-h" className="p-5">
            <h2 id="account-h" className="font-medium">
              Account
            </h2>
            <dl className="mt-2 divide-y divide-white/[0.06]">
              <Row label="Email">
                {u.email}{" "}
                {u.emailVerified ? (
                  <Pill tone="good">Verified</Pill>
                ) : (
                  <Pill tone="warn">Unverified</Pill>
                )}
              </Row>
              <Row label="User ID">
                <span className="font-mono text-xs">{u.id}</span>
              </Row>
              <Row label="Joined">{dateTime.format(u.createdAt)} UTC</Row>
              <Row label="Sign-in">
                {d.accounts
                  .map((a) => (a.provider === "credential" ? "Password" : a.provider))
                  .join(", ") || "–"}{" "}
                {u.twoFactorEnabled ? <Pill tone="good">Two-step on</Pill> : null}
              </Row>
              <Row label="Sessions">
                {d.sessions?.count ?? 0} active · last seen {ago(d.sessions?.lastActive)}
              </Row>
              <Row label="Plan">{u.plan ?? "free"}</Row>
              {u.banned ? (
                <Row label="Suspension">{u.banReason ?? "No reason recorded"}</Row>
              ) : null}
            </dl>
          </Glass>

          {d.pages.map((p) => (
            <Glass
              as="section"
              key={p.id}
              aria-label={`Page /${p.slug}`}
              className="grid gap-4 p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium">
                  <Link href={`/${p.slug}`} target="_blank" className="hover:underline">
                    /{p.slug}
                  </Link>
                </h2>
                {p.suspendedAt ? (
                  <Pill tone="bad">Hidden</Pill>
                ) : p.published ? (
                  <Pill tone="good">Live</Pill>
                ) : (
                  <Pill>Draft</Pill>
                )}
                {p.flaggedLinks > 0 ? (
                  <Pill tone="bad">{p.flaggedLinks} disabled links</Pill>
                ) : null}
                <span className="ml-auto text-xs text-ink-400">
                  {num.format(p.views)} views · {p.blocks} blocks
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.suspendedAt ? (
                  <ConfirmAction
                    label="Restore page"
                    title={`Restore /${p.slug}?`}
                    description="The page becomes visible again."
                    action={restoreReportedPage}
                    payload={{ profileId: p.id }}
                    reason={{ label: "Why is it restored?", required: true }}
                  />
                ) : (
                  <ConfirmAction
                    label="Hide page"
                    title={`Hide /${p.slug}?`}
                    description="The page returns 404 until restored. The owner sees your reason on their dashboard and can appeal."
                    action={suspendPage}
                    payload={{ profileId: p.id }}
                    reason={{
                      label: "Statement of reasons",
                      hint: "Name the rule or law and the facts.",
                      required: true,
                    }}
                    danger
                  />
                )}
              </div>
              <div className="border-t border-white/[0.06] pt-4">
                <h3 className="mb-2 text-sm font-medium text-ink-200">Badges</h3>
                <BadgeForm slug={p.slug} current={p.badges} />
              </div>
            </Glass>
          ))}

          <Glass as="section" aria-labelledby="reports-h" className="p-5">
            <h2 id="reports-h" className="font-medium">
              Reports about this user
            </h2>
            {d.reports.length === 0 ? (
              <p className="mt-2 text-sm text-ink-400">None.</p>
            ) : (
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {d.reports.map((r) => (
                  <li key={r.id} className="py-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill
                        tone={
                          r.status === "open" ? "warn" : r.status === "actioned" ? "bad" : "neutral"
                        }
                      >
                        {r.status}
                      </Pill>
                      <span className="text-ink-200">{REPORT_REASONS[r.reason]}</span>
                      <span className="ml-auto text-xs text-ink-400">{ago(r.createdAt)}</span>
                    </div>
                    {r.decision ? <p className="mt-1 text-ink-300">{r.decision}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Glass>

          <Glass as="section" aria-labelledby="history-h" className="p-5">
            <h2 id="history-h" className="font-medium">
              Activity
            </h2>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-ink-400">Nothing recorded.</p>
            ) : (
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap gap-x-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 font-mono text-xs break-words text-ink-200">
                      {describe(h.action, h.metadata)}
                    </span>
                    <span className="text-xs text-ink-400">
                      {h.actorId === u.id ? "self" : `@${h.actor ?? "deleted"}`} ·{" "}
                      {ago(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Glass>
        </div>

        <div className="grid content-start gap-5">
          <Glass as="section" aria-labelledby="actions-h" className="grid gap-3 p-5">
            <h2 id="actions-h" className="font-medium">
              Actions
            </h2>
            {protectedTarget ? (
              <p className="text-sm text-ink-400">
                {self
                  ? "You can't suspend, delete or change the role of your own account."
                  : owner
                    ? "This is the owner of Refract. Their account can't be suspended, deleted, signed out or demoted here."
                    : "This is an admin. Remove their admin role before suspending or deleting the account."}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {!u.emailVerified ? (
                <ConfirmAction
                  label="Mark email verified"
                  title="Mark this email as verified?"
                  description="Only do this if you've confirmed they own the address."
                  action={verifyEmail}
                  payload={{ userId: u.id }}
                />
              ) : null}
              {self || !owner ? (
                <ConfirmAction
                  label="Sign out everywhere"
                  title="Sign this user out on every device?"
                  action={revokeSessions}
                  payload={{ userId: u.id }}
                />
              ) : null}
              {!self && !owner ? (
                u.role === "admin" ? (
                  <ConfirmAction
                    label="Remove admin"
                    title="Remove admin role?"
                    description="They lose access to this area and are signed out."
                    action={setRole}
                    payload={{ userId: u.id, role: "user" }}
                  />
                ) : (
                  <ConfirmAction
                    label="Make admin"
                    title={`Make @${u.username} an admin?`}
                    description="Admins can see every account and take any action here."
                    action={setRole}
                    payload={{ userId: u.id, role: "admin" }}
                    confirmText={u.username ?? u.email}
                  />
                )
              ) : null}
              {!protectedTarget ? (
                u.banned ? (
                  <ConfirmAction
                    label="Lift suspension"
                    title="Lift this suspension?"
                    description="They can sign in again and their page becomes visible, unless it's hidden separately."
                    action={unbanUser}
                    payload={{ userId: u.id }}
                    reason={{ label: "Note (optional)", required: false }}
                  />
                ) : (
                  <ConfirmAction
                    label="Suspend account"
                    title={`Suspend @${u.username}?`}
                    description="They're signed out, can't sign in, and their page disappears. The reason is recorded with each of their pages."
                    action={banUser}
                    payload={{ userId: u.id }}
                    reason={{
                      label: "Statement of reasons",
                      hint: "Name the rule or law and the facts. The owner can appeal.",
                      required: true,
                    }}
                    danger
                  />
                )
              ) : null}
            </div>
            {!protectedTarget ? (
              <div className="border-t border-white/[0.06] pt-3">
                <ConfirmAction
                  label="Delete account"
                  title={`Delete @${u.username} permanently?`}
                  description="Removes the account, pages, analytics and uploaded files. This can't be undone."
                  action={deleteUser}
                  payload={{ userId: u.id }}
                  reason={{ label: "Reason (kept in the audit log)", required: true }}
                  confirmText={u.username ?? u.email}
                  danger
                  variant="ghost"
                />
              </div>
            ) : null}
          </Glass>

          <Glass as="section" aria-labelledby="notes-h" className="grid gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="notes-h" className="font-medium">
                Staff notes
              </h2>
              <ConfirmAction
                label="Add note"
                title="Add a staff note"
                description="Only admins see notes."
                action={addNote}
                payload={{ userId: u.id }}
                reason={{ label: "Note", required: true }}
                variant="ghost"
              />
            </div>
            {notes.length === 0 ? (
              <p className="text-sm text-ink-400">No notes.</p>
            ) : (
              <ul className="grid gap-2">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-sm"
                  >
                    <p className="whitespace-pre-line text-ink-100">
                      {String(n.metadata.note ?? "")}
                    </p>
                    <p className="mt-1 text-xs text-ink-400">
                      @{n.actor ?? "deleted"} · {ago(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Glass>
        </div>
      </div>
    </>
  );
}
