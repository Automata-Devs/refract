import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { listAudit, listUsers, overview } from "@/server/admin";
import { heardFromLabel } from "@/config/heard-from";
import { heardFromTotals } from "@/server/heard-from";
import { BarChart } from "./bar-chart";
import { ago, num, PageHeader, Pill, Stat } from "./ui";
import { redirect } from "next/navigation";
import { isAdmin, isModerator } from "@/lib/roles";
import { requireStaff } from "@/server/session";
import { discordAppStatus, gatewayStatus } from "@/server/discord";
import { ConfirmAction } from "./forms";
import { registerDiscordCommands } from "./actions";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverview() {
  const me = await requireStaff();
  // Support staff only work through contact messages.
  if (!isModerator(me.role)) redirect("/admin/reports");
  // The audit log is for admins; moderators don't see other staff members' actions.
  const admin = isAdmin(me.role);
  const [o, recentUsers, heardFrom, recentActions] = await Promise.all([
    overview(),
    listUsers({ q: "", filter: "all", page: 0 }),
    heardFromTotals(),
    admin ? listAudit({ action: "admin.", actor: "", page: 0 }) : null,
  ]);
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
  return (
    <>
      <PageHeader title="Overview" description="How Refract is doing, and what needs attention." />

      <section
        aria-label="Needs attention"
        className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3"
      >
        <Stat
          label="Open reports"
          value={o.reports.open}
          tone="warn"
          href="/admin/reports"
          detail={`${o.reports.week} new this week`}
        />
        <Stat
          label="Disabled links"
          value={o.links.flagged}
          href="/admin/links"
          detail={`${num.format(o.links.unchecked)} not yet scanned`}
        />
        <Stat
          label="Suspended"
          value={o.pages.suspended + o.users.banned}
          href="/admin/pages?filter=suspended"
          detail={`${o.pages.suspended} pages · ${o.users.banned} accounts`}
        />
      </section>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Users"
          value={o.users.total}
          href="/admin/users"
          detail={`+${o.users.day} today · +${o.users.week} this week`}
        />
        <Stat
          label="Published pages"
          value={o.pages.published}
          href="/admin/pages?filter=published"
          detail={`${pct(o.pages.published, o.pages.total)} of ${num.format(o.pages.total)} pages`}
        />
        <Stat
          label="Views, last 7 days"
          value={o.events.views}
          detail={`${num.format(o.pages.views)} all time`}
        />
        <Stat
          label="Clicks, last 7 days"
          value={o.events.clicks}
          detail={`${pct(o.events.clicks, o.events.views)} of views`}
        />
        <Stat
          label="Verified emails"
          value={pct(o.users.verified, o.users.total)}
          href="/admin/users?filter=unverified"
          detail={`${num.format(o.users.total - o.users.verified)} unverified`}
        />
        <Stat label="Signups, 30 days" value={o.users.month} href="/admin/users?filter=new" />
        <Stat label="Uploads, 7 days" value={o.uploads.week} href="/admin/media" />
        <Stat label="Staff" value={o.users.staff} href="/admin/users?filter=staff" />
      </section>

      <section aria-label="Trends" className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
        <Glass as="div" className="p-5">
          <BarChart
            label="Signups per day"
            unit="signups"
            data={o.series.map((d) => ({ day: d.day, value: d.signups }))}
          />
        </Glass>
        <Glass as="div" className="p-5">
          <BarChart
            label="Page views per day"
            unit="views"
            data={o.series.map((d) => ({ day: d.day, value: d.views }))}
          />
        </Glass>
      </section>

      <HeardFromCard rows={heardFrom} />

      <div
        className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${recentActions ? "lg:grid-cols-2" : ""}`}
      >
        <Glass as="section" aria-labelledby="new-users" className="p-5">
          <div className="flex items-center justify-between">
            <h2 id="new-users" className="font-medium">
              Newest users
            </h2>
            <Link href="/admin/users" className="text-sm text-ink-300 hover:text-ink-100">
              All users →
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-white/[0.06]">
            {recentUsers.rows.slice(0, 6).map((u) => (
              <li key={u.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Link
                  href={`/admin/users/${u.id}`}
                  className="min-w-0 flex-1 truncate text-ink-100 hover:underline"
                >
                  @{u.username ?? "–"} <span className="text-ink-400">{u.name}</span>
                </Link>
                {!u.emailVerified ? <Pill tone="warn">Unverified</Pill> : null}
                {u.published ? <Pill tone="good">Live</Pill> : null}
                <span className="shrink-0 text-xs text-ink-400">{ago(u.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Glass>
        {recentActions ? (
          <Glass as="section" aria-labelledby="staff-actions" className="p-5">
            <div className="flex items-center justify-between">
              <h2 id="staff-actions" className="font-medium">
                Recent staff actions
              </h2>
              <Link
                href="/admin/audit?action=admin."
                className="text-sm text-ink-300 hover:text-ink-100"
              >
                Audit log →
              </Link>
            </div>
            {recentActions.rows.length === 0 ? (
              <p className="mt-3 text-sm text-ink-400">No staff actions yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {recentActions.rows.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-mono text-xs text-ink-200">
                      {a.action}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ink-400">
                      by @{a.actor ?? "deleted"}
                    </span>
                    <span className="shrink-0 text-xs text-ink-400">{ago(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Glass>
        ) : null}
      </div>
      {admin ? <DiscordAppCard gateway={await gatewayStatus()} /> : null}
    </>
  );
}

/** Answers to "How did you find Refract?" at sign-up, as a bar per answer. */
function HeardFromCard({ rows }: { rows: { source: string; n: number }[] }) {
  const total = rows.reduce((n, r) => n + r.n, 0);
  const max = rows[0]?.n ?? 1;
  return (
    <Glass as="section" aria-labelledby="heard-from" className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="heard-from" className="font-medium">
          How people found Refract
        </h2>
        <span className="text-sm text-ink-400 tabular-nums">
          {num.format(total)} {total === 1 ? "answer" : "answers"}
        </span>
      </div>
      {total === 0 ? (
        <p className="mt-3 text-sm text-ink-400">
          No answers yet. New accounts are asked when they sign up.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2.5">
          {rows.map((r) => (
            <li
              key={r.source}
              className="grid grid-cols-[9rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm sm:grid-cols-[15rem_minmax(0,1fr)_5.5rem]"
            >
              <span className="text-ink-200">{heardFromLabel(r.source)}</span>
              <span aria-hidden className="h-2">
                <span
                  className="block h-full min-w-1 rounded-r-full bg-(--accent)"
                  style={{ width: `${(100 * r.n) / max}%` }}
                />
              </span>
              <span className="text-right text-ink-300 tabular-nums">
                {num.format(r.n)}{" "}
                <span className="text-ink-400">({Math.round((100 * r.n) / total)}%)</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Glass>
  );
}

/** The Refract Discord app: what's set up, and a button to (re)register its slash commands. */
function DiscordAppCard({ gateway }: { gateway: Awaited<ReturnType<typeof gatewayStatus>> }) {
  const s = discordAppStatus();
  const row = (ok: boolean, text: string) => (
    <li className="flex gap-2">
      <span className={ok ? "text-emerald-300" : "text-ink-400"}>{ok ? "✓" : "○"}</span>
      {text}
    </li>
  );
  return (
    <Glass as="section" aria-labelledby="discord-app" className="grid gap-3 p-5">
      <h2 id="discord-app" className="font-medium">
        Discord app
      </h2>
      <ul className="grid gap-1 text-sm text-ink-300">
        {row(s.interactions, "Public key set (DISCORD_PUBLIC_KEY)")}
        {row(s.commands, "Client id and secret set (linking and commands)")}
        {gateway
          ? row(
              gateway.connected,
              gateway.connected
                ? `Online as ${gateway.tag ?? "the bot"}${gateway.since ? ` since ${ago(new Date(gateway.since))}` : ""}`
                : (gateway.stopped ?? gateway.lastError ?? "Connecting to Discord…"),
            )
          : row(false, "Online status: only on the deployed site")}
      </ul>
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-ink-400">Interactions endpoint URL</dt>
          <dd className="font-mono text-xs break-all text-ink-100">{s.endpoint}</dd>
        </div>
        <div>
          <dt className="text-ink-400">OAuth2 redirect</dt>
          <dd className="font-mono text-xs break-all text-ink-100">{s.redirect}</dd>
        </div>
      </dl>
      {gateway?.limited ? (
        <p className="text-sm text-[#ffc2c8]">
          Server Members and Message Content intents are off, so logs are limited.
        </p>
      ) : null}
      <div>
        <Link href="/admin/discord" className={buttonClass({ variant: "glass", size: "sm" })}>
          Bot settings
        </Link>
      </div>
      {s.commands ? (
        <div>
          <ConfirmAction
            label="Register slash commands"
            title="Register /profile and /link with Discord?"
            description="Replaces the app's commands. Run it again after a change to the commands."
            action={registerDiscordCommands}
            payload={{}}
          />
        </div>
      ) : null}
    </Glass>
  );
}
