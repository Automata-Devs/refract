import { heardFromLabel } from "@/config/heard-from";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Glass } from "@/components/ui/glass";
import { REPORT_REASONS } from "@/lib/validation/report";
import { BadgeArt } from "@/components/profile/badges";
import { BADGES } from "@/lib/validation/details";
import { isAdmin, isOwner, isStaff, roleLabel } from "@/lib/roles";
import { actionTitle } from "@/lib/moderation";
import { billing } from "@/config/billing";
import { getUserDetail } from "@/server/admin";
import { billingActive } from "@/server/billing";
import { actionsFor } from "@/server/appeals";
import { strikeCount } from "@/server/enforcement";
import { requireModerator } from "@/server/session";
import {
  addNote,
  removeAction,
  deleteUser,
  disableTwoFactor,
  forcePasswordReset,
  revokeSessions,
  sendPasswordReset,
  setPlusGift,
  setRole,
  suspendPage,
  unbanUser,
  verifyEmail,
  restoreReportedPage,
} from "../../actions";
import { AccountActionForm, BadgeForm, ConfirmAction, FixProfileForm } from "../../forms";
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
  const me = await requireModerator();
  const { id } = await params;
  const d = await getUserDetail(decodeURIComponent(id));
  if (!d) notFound();
  const [modHistory, strikes] = await Promise.all([actionsFor(d.user.id), strikeCount(d.user.id)]);
  const u = d.user;
  const self = u.id === me.id;
  const owner = isOwner(u.role);
  const role = roleLabel(u.role);
  // Moderators handle reports and regular accounts; roles, badges and deletion are for admins,
  // and only the owner gives or takes away the admin role. The owner can act on staff directly.
  const iAmAdmin = isAdmin(me.role);
  const iAmOwner = isOwner(me.role);
  const otherStaff = isStaff(u.role) && !self;
  const protectedTarget = self || owner || (otherStaff && !iAmOwner);
  const hasPassword = d.accounts.some((a) => a.provider === "credential");
  const roleChange = (
    to: "admin" | "moderator" | "support" | "user",
    label: string,
    description: string,
  ) => (
    <ConfirmAction
      key={to}
      label={label}
      title={`${label}: @${u.username ?? u.email}?`}
      description={description}
      action={setRole}
      payload={{ userId: u.id, role: to }}
      confirmText={to === "admin" ? (u.username ?? u.email) : undefined}
    />
  );
  const ROLE_CHOICES = {
    moderator: [
      "Make moderator",
      "Moderators handle reports and can suspend regular accounts, hide pages, disable links and remove uploads.",
    ],
    support: [
      "Make support",
      "Support staff see only contact-form messages and can close them. They can't moderate anything.",
    ],
    admin: [
      "Make admin",
      "Admins can see every account and take any action here, including roles and deleting accounts.",
    ],
  } as const;
  const current = (u.role ?? "user") as "admin" | "moderator" | "support" | "user";
  const roleActions =
    !iAmAdmin || self || owner || (current === "admin" && !iAmOwner)
      ? []
      : [
          ...(["moderator", "support", ...(iAmOwner ? (["admin"] as const) : [])] as const)
            .filter((r) => r !== current)
            .map((r) => roleChange(r, ROLE_CHOICES[r][0], ROLE_CHOICES[r][1])),
          ...(current !== "user"
            ? [
                roleChange(
                  "user",
                  `Remove ${roleLabel(current)?.toLowerCase()}`,
                  "They lose access to this area and are signed out.",
                ),
              ]
            : []),
        ];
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
          {role ? <Pill tone="accent">{role}</Pill> : null}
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
              <Row label="UID">
                <span className="font-mono text-xs tabular-nums">#{u.uid}</span>
              </Row>
              <Row label="User ID">
                <span className="font-mono text-xs">{u.id}</span>
              </Row>
              <Row label="Joined">{dateTime.format(u.createdAt)} UTC</Row>
              <Row label="Found us via">{d.heardFrom ? heardFromLabel(d.heardFrom) : "–"}</Row>
              <Row label="Sign-in">
                {d.accounts
                  .map((a) => (a.provider === "credential" ? "Password" : a.provider))
                  .join(", ") || "–"}{" "}
                {u.twoFactorEnabled ? <Pill tone="good">Two-step on</Pill> : null}
              </Row>
              <Row label="Sessions">
                {d.sessions?.count ?? 0} active · last seen {ago(d.sessions?.lastActive)}
              </Row>
              <Row label="Plan">
                {u.plan === "plus" ? billing.name : "Free"}{" "}
                {u.planGift ? <Pill tone="accent">Gift</Pill> : null}
                {billingActive() ? null : <Pill>Not on sale</Pill>}
              </Row>
              {u.banned ? <Row label="Ban">{u.banReason ?? "No reason recorded"}</Row> : null}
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
              <dl className="grid gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm">
                <div className="flex gap-2">
                  <dt className="text-ink-400">Name</dt>
                  <dd className="break-words text-ink-100">{p.displayName}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-ink-400">Bio</dt>
                  <dd className="break-words whitespace-pre-line text-ink-100">
                    {p.bio || <span className="text-ink-400">Empty</span>}
                  </dd>
                </div>
              </dl>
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
                ) : self || owner ? null : (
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
                {iAmAdmin ? (
                  <BadgeForm slug={p.slug} current={p.badges} />
                ) : p.badges.length ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-200">
                    {p.badges.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <BadgeArt badge={b} className="size-5" />
                        {BADGES[b].label}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-400">None given. Admins give badges.</p>
                )}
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
                    : u.role === "admin" && !iAmOwner
                      ? "This is an admin. Only the owner can change an admin's role."
                      : iAmAdmin
                        ? `This is a ${role?.toLowerCase()}. Remove their role before suspending or deleting the account.`
                        : "This is a member of staff. Only an admin can change their account."}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {iAmAdmin && !u.emailVerified ? (
                <ConfirmAction
                  label="Mark email verified"
                  title="Mark this email as verified?"
                  description="Only do this if you've confirmed they own the address."
                  action={verifyEmail}
                  payload={{ userId: u.id }}
                />
              ) : null}
              {self || (!owner && (iAmAdmin || !isStaff(u.role))) ? (
                <ConfirmAction
                  label="Sign out everywhere"
                  title="Sign this user out on every device?"
                  action={revokeSessions}
                  payload={{ userId: u.id }}
                />
              ) : null}
              {!protectedTarget && hasPassword ? (
                <ConfirmAction
                  label="Send password reset"
                  title="Email a password reset link?"
                  description={`A link to choose a new password goes to ${u.email}. It works for an hour, and their current password keeps working until they use it.`}
                  action={sendPasswordReset}
                  payload={{ userId: u.id }}
                  reason={{ label: "Why (ticket or note)", required: true }}
                />
              ) : null}
              {!protectedTarget && iAmAdmin && hasPassword ? (
                <ConfirmAction
                  label="Force password reset"
                  title="Lock the password and send a reset link?"
                  description={`Their current password stops working right away and every device is signed out. They get back in only through the reset link sent to ${u.email}. Use this when an account looks taken over.`}
                  action={forcePasswordReset}
                  payload={{ userId: u.id }}
                  reason={{ label: "Why (ticket or note)", required: true }}
                  danger
                />
              ) : null}
              {!protectedTarget && iAmAdmin && u.twoFactorEnabled ? (
                <ConfirmAction
                  label="Turn off two-step login"
                  title="Turn off two-step login?"
                  description="Their authenticator and backup codes are removed and every device is signed out. Only do this once they've proved they own the account."
                  action={disableTwoFactor}
                  payload={{ userId: u.id }}
                  reason={{ label: "How they proved it's theirs", required: true }}
                  danger
                />
              ) : null}
              {iAmAdmin ? (
                <ConfirmAction
                  label={u.planGift ? `Take back ${billing.name}` : `Give ${billing.name}`}
                  title={
                    u.planGift
                      ? `Take back the ${billing.name} gift?`
                      : `Give @${u.username} ${billing.name} for free?`
                  }
                  description={
                    u.planGift
                      ? "They go back to the free plan, unless they also pay for it."
                      : "It lasts until you take it back. It doesn't touch a subscription they pay for."
                  }
                  action={setPlusGift}
                  payload={{ userId: u.id, gift: !u.planGift }}
                  reason={{ label: "Why (kept in the audit log)", required: true }}
                />
              ) : null}
              {roleActions}
              {!protectedTarget ? (
                u.banned ? (
                  <ConfirmAction
                    label="Lift ban"
                    title="Lift every ban in force?"
                    description="The bans are reversed and stop counting as strikes. Their page becomes visible again, unless it's hidden separately."
                    action={unbanUser}
                    payload={{ userId: u.id }}
                    reason={{ label: "Note (optional)", required: false }}
                  />
                ) : null
              ) : null}
            </div>
            {!protectedTarget ? (
              <details className="border-t border-white/[0.06] pt-3">
                <summary className="cursor-pointer text-sm font-medium text-ink-200">
                  Warn or ban
                </summary>
                <div className="mt-3">
                  <AccountActionForm userId={u.id} strikes={strikes} canPermaban={iAmAdmin} />
                </div>
              </details>
            ) : null}
            {!protectedTarget ? (
              <details className="border-t border-white/[0.06] pt-3">
                <summary className="cursor-pointer text-sm font-medium text-ink-200">
                  Fix profile
                </summary>
                <div className="mt-3">
                  <FixProfileForm userId={u.id} pages={d.pages} />
                </div>
              </details>
            ) : null}
            {iAmAdmin && !protectedTarget ? (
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

          <Glass as="section" aria-labelledby="history-h" className="grid gap-3 p-5">
            <h2 id="history-h" className="font-medium">
              Moderation history
            </h2>
            {modHistory.length === 0 ? (
              <p className="text-sm text-ink-400">No warnings, bans or fixes.</p>
            ) : (
              <ul className="grid gap-2">
                {modHistory.map(({ action: a, by, appealStatus }) => (
                  <li
                    key={a.id}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-sm"
                  >
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-ink-100">{actionTitle(a)}</span>
                      {a.rule ? <Pill>{REPORT_REASONS[a.rule]}</Pill> : null}
                      {a.reversedAt ? <Pill tone="good">Reversed</Pill> : null}
                      {appealStatus ? <Pill>Appeal {appealStatus}</Pill> : null}
                      {a.reviewStatus === "overturned" ? <Pill tone="bad">Overturned</Pill> : null}
                    </p>
                    <p className="mt-1 line-clamp-3 whitespace-pre-line text-ink-300">{a.reason}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-ink-400">
                        {a.source === "auto" ? "Auto-mod" : `@${by ?? "deleted"}`} ·{" "}
                        {ago(a.createdAt)}
                      </p>
                      {!a.reversedAt && !self && (iAmAdmin || a.kind !== "ban" || a.endsAt) ? (
                        <ConfirmAction
                          label="Remove"
                          title={`Remove "${actionTitle(a)}" from their record?`}
                          description="It stops counting as a strike. A ban lifts and a fixed profile field goes back. They're told why."
                          action={removeAction}
                          payload={{ actionId: a.id }}
                          reason={{ label: "Why is it removed?", required: true }}
                          variant="ghost"
                        />
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Glass>

          <Glass as="section" aria-labelledby="notes-h" className="grid gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="notes-h" className="font-medium">
                Staff notes
              </h2>
              <ConfirmAction
                label="Add note"
                title="Add a staff note"
                description="Only staff see notes."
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
