import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { Glass } from "@/components/ui/glass";
import { REPORT_REASONS, type ModerationAction } from "@/lib/validation/report";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { listReports } from "@/server/moderation";
import { getBadges } from "@/server/profiles";
import { requireAdmin } from "@/server/session";
import { BadgeForm, DecisionForm, RestoreForm } from "./forms";

export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

type Report = Awaited<ReturnType<typeof listReports>>[number];

function allowedActions(r: Report): ModerationAction[] {
  if (!r.profileId) return ["dismiss"];
  return r.blockId
    ? ["dismiss", "disable_link", "suspend_page", "ban_account"]
    : ["dismiss", "suspend_page", "ban_account"];
}

function ReportCard({ r }: { r: Report }) {
  return (
    <Glass as="article" className="grid gap-4 p-5" aria-label={`Report ${r.id.slice(0, 8)}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge>{REPORT_REASONS[r.reason]}</Badge>
        <span className="font-mono text-xs text-ink-400">{r.id.slice(0, 8).toUpperCase()}</span>
        <span className="text-ink-400">{date.format(r.createdAt)} UTC</span>
        {r.slug ? (
          <Link href={`/${r.slug}`} target="_blank" className="font-mono text-ink-200 underline">
            /{r.slug}
          </Link>
        ) : (
          <span className="text-ink-400">General message</span>
        )}
        {r.suspended ? <Badge className="text-danger">Page hidden</Badge> : null}
        {r.ownerBanned ? <Badge className="text-danger">Account suspended</Badge> : null}
      </div>
      {r.blockId ? (
        <p className="text-sm text-ink-300">
          Link: <span className="text-ink-100">{r.blockTitle ?? "deleted"}</span>{" "}
          <span className="font-mono text-xs break-all text-ink-400">{r.blockUrl}</span>
          {r.blockSafety === "flagged" ? (
            <Badge className="ml-2 text-danger">Disabled</Badge>
          ) : null}
        </p>
      ) : null}
      <p className="text-sm whitespace-pre-line text-ink-100">{r.details}</p>
      {r.reporterEmail ? (
        <p className="text-sm text-ink-400">
          Reply to: <a href={`mailto:${r.reporterEmail}`}>{r.reporterEmail}</a>
        </p>
      ) : null}
      {r.status === "open" ? (
        <DecisionForm reportId={r.id} allowed={allowedActions(r)} />
      ) : (
        <div className="grid gap-3 border-t border-white/10 pt-3 text-sm">
          <p className="text-ink-300">
            <span className="font-medium text-ink-100">
              {r.status === "dismissed" ? "Dismissed" : "Actioned"}
            </span>
            {r.handledAt ? ` · ${date.format(r.handledAt)} UTC` : ""}
          </p>
          <p className="whitespace-pre-line text-ink-200">{r.decision}</p>
          {r.suspended && r.profileId ? <RestoreForm profileId={r.profileId} /> : null}
        </div>
      )}
    </Glass>
  );
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const query = await searchParams;
  const view = query.view === "handled" ? "handled" : "open";
  const badgeSlug = typeof query.badges === "string" ? query.badges.trim().slice(0, 40) : "";
  const badgeTarget = badgeSlug ? await getBadges(badgeSlug) : null;
  const reports = await listReports(view);
  const tab = (v: "open" | "handled", label: string) => (
    <Link
      href={v === "open" ? "/admin" : "/admin?view=handled"}
      aria-current={view === v ? "page" : undefined}
      className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
    >
      {label}
    </Link>
  );
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/dashboard" aria-label="Refract dashboard">
          <Logo />
        </Link>
        <nav aria-label="Reports" className="flex gap-1">
          {tab("open", "Open")}
          {tab("handled", "Handled")}
        </nav>
      </header>
      <Glass as="section" aria-labelledby="badges-heading" className="grid gap-4 p-5">
        <h2 id="badges-heading" className="font-medium">
          Badges
        </h2>
        <form className="flex items-end gap-2" action="/admin">
          <Field
            label="Username"
            name="badges"
            defaultValue={badgeSlug}
            className="min-w-0 flex-1"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Button type="submit" variant="ghost">
            Find
          </Button>
        </form>
        {badgeSlug ? (
          badgeTarget ? (
            <div className="grid gap-3">
              <p className="text-sm text-ink-300">
                {badgeTarget.displayName}{" "}
                <span className="font-mono text-ink-400">@{badgeTarget.slug}</span>
              </p>
              <BadgeForm
                key={badgeTarget.slug}
                slug={badgeTarget.slug}
                current={badgeTarget.badges}
              />
            </div>
          ) : (
            <p className="text-sm text-ink-400">No page with that username.</p>
          )
        ) : null}
      </Glass>
      <h1 className="font-display text-4xl tracking-tight">Moderation</h1>
      {reports.length === 0 ? (
        <p className="text-ink-400">
          {view === "open" ? "No open reports." : "Nothing handled yet."}
        </p>
      ) : (
        reports.map((r) => <ReportCard key={r.id} r={r} />)
      )}
    </main>
  );
}
