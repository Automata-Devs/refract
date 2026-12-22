import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { billing, formatPrice } from "@/config/billing";
import { cn } from "@/lib/cn";
import { listAudit, listUsers, overview, prismNumbers } from "@/server/admin";
import { pendingAppealCount, unreviewedCount } from "@/server/appeals";
import { pendingApplicationCount } from "@/server/applications";
import { billingActive } from "@/server/billing";
import { waitlistCounts } from "@/server/invites";
import { heardFromLabel } from "@/config/heard-from";
import { heardFromTotals } from "@/server/heard-from";
import { BarChart } from "./bar-chart";
import { ago, num, PageHeader, Pill } from "./ui";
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
  const [o, prism, recentUsers, heardFrom, recentActions, queues] = await Promise.all([
    overview(),
    admin ? prismNumbers() : null,
    listUsers({ q: "", filter: "all", page: 0 }),
    heardFromTotals(),
    admin ? listAudit({ action: "admin.", actor: "", page: 0 }) : null,
    Promise.all([
      pendingAppealCount(),
      unreviewedCount(),
      admin ? pendingApplicationCount() : 0,
      admin ? waitlistCounts() : null,
    ]),
  ]);
  const [appeals, unreviewed, applications, waitlist] = queues;
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

  // What staff can act on, most urgent first. Admin-only queues are left out for moderators.
  const todo: Todo[] = [
    {
      n: o.reports.open,
      label: "Open reports",
      detail: `${num.format(o.reports.week)} came in this week`,
      href: "/admin/reports",
      urgent: true,
    },
    { n: appeals, label: "Appeals waiting", href: "/admin/appeals", urgent: true },
    {
      n: unreviewed.all,
      label: "Decisions to review",
      detail: `${num.format(unreviewed.auto)} made by auto-mod`,
      href: "/admin/decisions",
    },
    ...(admin
      ? [
          { n: applications as number, label: "Applications", href: "/admin/applications" },
          {
            n: waitlist?.waiting ?? 0,
            label: "On the waitlist",
            detail: `${num.format(waitlist?.invited ?? 0)} invited so far`,
            href: "/admin/waitlist",
          },
        ]
      : []),
    {
      n: o.links.unchecked,
      label: "Links not yet scanned",
      detail: `${num.format(o.links.flagged)} disabled by the scanner`,
      href: "/admin/links",
    },
  ];
  const waiting = todo.filter((t) => t.n > 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <PageHeader
        title="Overview"
        description="What needs doing first, then how Refract is doing."
      />

      <section aria-labelledby="todo" className="grid gap-3">
        <h2 id="todo" className="font-display text-2xl tracking-tight">
          {waiting.length ? "Needs attention" : "All clear"}
        </h2>
        {waiting.length === 0 ? (
          <p className="text-sm text-ink-300">
            No reports, appeals or other queues are waiting. Nice.
          </p>
        ) : null}
        <ul className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
          {[...waiting, ...todo.filter((t) => t.n === 0)].map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                className="group grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-4 py-3.5 transition-colors hover:bg-white/[0.025] sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
              >
                <span
                  className={cn(
                    "font-display text-3xl leading-none tabular-nums",
                    t.n === 0 ? "text-ink-500" : t.urgent ? "text-[#ffc46b]" : "text-ink-50",
                  )}
                >
                  {num.format(t.n)}
                </span>
                <span className="min-w-0">
                  <span className={t.n === 0 ? "text-ink-400" : "text-ink-100"}>{t.label}</span>
                  {t.detail ? <span className="block text-xs text-ink-400">{t.detail}</span> : null}
                </span>
                <ChevronRight
                  className="size-4 text-ink-500 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-200"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="numbers" className="grid gap-5">
        <h2 id="numbers" className="font-display text-2xl tracking-tight">
          How it&apos;s going
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
          <Figure
            label="Accounts"
            value={o.users.total}
            href="/admin/users"
            detail={`${num.format(o.users.week)} new this week, ${num.format(o.users.day)} today`}
          />
          <Figure
            label="Live pages"
            value={o.pages.published}
            href="/admin/pages?filter=published"
            detail={`${pct(o.pages.published, o.pages.total)} of ${num.format(o.pages.total)} pages`}
          />
          <Figure
            label="Views, 7 days"
            value={o.events.views}
            detail={`${num.format(o.pages.views)} all time`}
          />
          <Figure
            label="Clicks, 7 days"
            value={o.events.clicks}
            detail={`${pct(o.events.clicks, o.events.views)} of views`}
          />
        </dl>
        <p className="text-sm text-ink-400">
          {pct(o.users.verified, o.users.total)} of accounts confirmed their email
          {o.users.total - o.users.verified ? (
            <>
              {" "}
              (
              <Link
                href="/admin/users?filter=unverified"
                className="underline underline-offset-2 hover:text-ink-200"
              >
                {num.format(o.users.total - o.users.verified)} haven&apos;t
              </Link>
              )
            </>
          ) : null}
          . {num.format(o.uploads.week)} uploads this week,{" "}
          <Link
            href="/admin/users?filter=staff"
            className="underline underline-offset-2 hover:text-ink-200"
          >
            {num.format(o.users.staff)} staff
          </Link>
          , {num.format(o.pages.suspended)} hidden pages and {num.format(o.users.banned)} suspended
          accounts.
        </p>
      </section>

      {prism ? <PrismSection p={prism} /> : null}

      <section
        aria-label="Trends"
        className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 border-t border-white/[0.07] pt-8 lg:grid-cols-2"
      >
        <BarChart
          label="Signups per day"
          unit="signups"
          data={o.series.map((d) => ({ day: d.day, value: d.signups }))}
        />
        <BarChart
          label="Page views per day"
          unit="views"
          data={o.series.map((d) => ({ day: d.day, value: d.views }))}
        />
      </section>

      <HeardFromCard rows={heardFrom} />

      <div
        className={`grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-12 ${recentActions ? "lg:grid-cols-2" : ""}`}
      >
        <section aria-labelledby="new-users" className="border-t border-white/[0.07] pt-6">
          <div className="flex items-center justify-between">
            <h2 id="new-users" className="font-medium">
              Newest accounts
            </h2>
            <Link href="/admin/users" className="text-sm text-ink-300 hover:text-ink-100">
              All users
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
        </section>
        {recentActions ? (
          <section aria-labelledby="staff-actions" className="border-t border-white/[0.07] pt-6">
            <div className="flex items-center justify-between">
              <h2 id="staff-actions" className="font-medium">
                Recent staff actions
              </h2>
              <Link
                href="/admin/audit?action=admin."
                className="text-sm text-ink-300 hover:text-ink-100"
              >
                Audit log
              </Link>
            </div>
            {recentActions.rows.length === 0 ? (
              <p className="mt-3 text-sm text-ink-400">No staff actions yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {recentActions.rows.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate text-xs text-ink-200">{a.action}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-400">
                      by @{a.actor ?? "deleted"}
                    </span>
                    <span className="shrink-0 text-xs text-ink-400">{ago(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
      {admin ? <DiscordAppCard gateway={await gatewayStatus()} /> : null}
    </div>
  );
}

type Todo = { n: number; label: string; detail?: string; href: string; urgent?: boolean };

/** One headline number: no card, a label, the figure and a line of context. */
function Figure({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: number;
  detail?: string;
  href?: string;
}) {
  const figure = (
    <dd className="text-ink-50 mt-1.5 font-display text-4xl leading-none tracking-tight tabular-nums">
      {num.format(value)}
    </dd>
  );
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-300">
        {href ? (
          <Link href={href} className="hover:text-ink-100 hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      {figure}
      {detail ? <dd className="mt-2 text-xs text-ink-400">{detail}</dd> : null}
    </div>
  );
}

/** Refract Prism: owners and purchases. Counts only, amounts are in Polar. */
function PrismSection({ p }: { p: Awaited<ReturnType<typeof prismNumbers>> }) {
  const bought = p.owners.total - p.owners.gifted;
  return (
    <section aria-labelledby="prism" className="grid gap-5 border-t border-white/[0.07] pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="prism" className="font-display text-2xl tracking-tight">
          {billing.name}
        </h2>
        <Link href="/admin/users?filter=prism" className="text-sm text-ink-300 hover:text-ink-100">
          See who has it
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
        <Figure
          label="Accounts with it"
          value={p.owners.total}
          detail={`${num.format(Math.max(bought, 0))} bought, ${num.format(p.owners.gifted)} gifted by staff`}
        />
        <Figure label="Purchases" value={p.orders.paid} detail="Paid orders that still count" />
        <Figure label="Purchases, 30 days" value={p.orders.month} />
        <Figure
          label="Refunded"
          value={p.orders.refunded}
          detail={`${num.format(p.orders.partly)} partly refunded`}
        />
      </dl>
      <p className="text-sm text-ink-400">
        {billingActive()
          ? `Sold for ${formatPrice(billing.price)} through Polar. Amounts, fees and tax are in the Polar dashboard.`
          : `Sales are switched off, so every account gets everything for now.`}
      </p>
    </section>
  );
}

/** Answers to "How did you find Refract?" at sign-up, as a bar per answer. */
function HeardFromCard({ rows }: { rows: { source: string; n: number }[] }) {
  const total = rows.reduce((n, r) => n + r.n, 0);
  const max = rows[0]?.n ?? 1;
  return (
    <section aria-labelledby="heard-from" className="border-t border-white/[0.07] pt-6">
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
    </section>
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
    <section aria-labelledby="discord-app" className="grid gap-3 border-t border-white/[0.07] pt-6">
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
    </section>
  );
}
