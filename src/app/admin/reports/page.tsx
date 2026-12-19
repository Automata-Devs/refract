import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Glass } from "@/components/ui/glass";
import { FIX_KEYS, type AccountAction } from "@/lib/moderation";
import { isAdmin, isModerator } from "@/lib/roles";
import { REPORT_REASONS, type ModerationAction } from "@/lib/validation/report";
import { suggestion } from "@/server/enforcement";
import { listReports, queueCounts, type QueueView } from "@/server/moderation";
import { AI_USER } from "@/lib/ai-judge";
import { aiDecideOpenReports, aiDecideReport, reopenAiReport } from "../actions";
import {
  ClaimButton,
  ConfirmAction,
  DecisionForm,
  EscalateForm,
  NoteForm,
  RestoreForm,
} from "../forms";
import { Empty, PageHeader } from "../ui";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Reports" };

const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

type Report = Awaited<ReturnType<typeof listReports>>[number];

/** Who the report is about: a message's sender, a page's owner, or the person auto-mod flagged. */
const ownerOf = (r: Report) => r.senderId ?? r.ownerId ?? r.subjectUserId;

function allowedActions(r: Report): ModerationAction[] {
  const out: ModerationAction[] = ["dismiss"];
  if (!ownerOf(r)) return out;
  if (r.messageId && !r.messageRemoved) out.push("remove_message");
  if (r.blockId && r.blockSafety !== "flagged") out.push("disable_link");
  if (r.profileId && !r.suspended) out.push("suspend_page");
  out.push(...FIX_KEYS);
  out.push("keep");
  return out;
}

type Ctx = { me: string; support: boolean; admin: boolean; suggested: Suggested | null };
type Suggested = { action: AccountAction; strikes: number };

function ReportCard({ r, ctx }: { r: Report; ctx: Ctx }) {
  const mine = r.claimedBy === ctx.me;
  return (
    <Glass as="article" className="grid gap-4 p-5" aria-label={`Report ${r.id.slice(0, 8)}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {r.priority >= 2 ? (
          <Badge className="text-danger">Urgent</Badge>
        ) : r.priority === 1 ? (
          <Badge className="text-(--accent)">High</Badge>
        ) : null}
        {r.source === "auto" ? <Badge title={r.autoRule}>Auto-mod · {r.autoRule}</Badge> : null}
        {r.escalated ? <Badge className="text-(--accent)">Escalated</Badge> : null}
        <Badge>{REPORT_REASONS[r.reason]}</Badge>
        <span className="font-mono text-xs text-ink-400">{r.id.slice(0, 8).toUpperCase()}</span>
        <span className="text-ink-400">{date.format(r.createdAt)} UTC</span>
        {r.messageId || (r.evidence && r.source === "user") ? <Badge>Message</Badge> : null}
        {r.senderId ? (
          <Link href={`/admin/users/${r.senderId}`} className="font-mono text-ink-200 underline">
            @{r.senderUsername ?? "unknown"}
          </Link>
        ) : null}
        {r.senderBanned ? <Badge className="text-danger">Sender suspended</Badge> : null}
        {r.slug ? (
          <>
            <Link href={`/${r.slug}`} target="_blank" className="font-mono text-ink-200 underline">
              /{r.slug}
            </Link>
            {r.ownerId ? (
              <Link href={`/admin/users/${r.ownerId}`} className="text-ink-300 underline">
                Owner
              </Link>
            ) : null}
          </>
        ) : r.evidence ? null : (
          <span className="text-ink-400">General message</span>
        )}
        {r.suspended ? <Badge className="text-danger">Page hidden</Badge> : null}
        {r.ownerBanned ? <Badge className="text-danger">Account suspended</Badge> : null}
        {r.subjectUserId && !r.senderId && !r.ownerId ? (
          <Link
            href={`/admin/users/${r.subjectUserId}`}
            className="font-mono text-ink-200 underline"
          >
            @{r.subjectUsername ?? "unknown"}
          </Link>
        ) : null}
        {r.status === "open" && !ctx.support ? (
          <span className="ml-auto flex items-center gap-2 text-xs text-ink-400">
            {r.claimedByName ? (mine ? "You're on it" : `@${r.claimedByName} is on it`) : null}
            <ClaimButton reportId={r.id} mine={mine} />
          </span>
        ) : null}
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
      {r.evidence ? (
        <figure className="grid gap-1">
          <figcaption className="text-xs text-ink-400">
            {r.source === "auto"
              ? "What auto-mod found"
              : "Reported message (copied when reported)"}
          </figcaption>
          <blockquote className="rounded-xl border border-white/10 bg-white/4 px-3 py-2 text-sm break-words whitespace-pre-line text-ink-100">
            {r.evidence}
          </blockquote>
        </figure>
      ) : null}
      {r.details ? <p className="text-sm whitespace-pre-line text-ink-100">{r.details}</p> : null}
      {r.reporterEmail ? (
        <p className="text-sm text-ink-400">
          Reply to: <a href={`mailto:${r.reporterEmail}`}>{r.reporterEmail}</a>
        </p>
      ) : null}
      {r.mediaKey ? (
        <p className="text-sm text-ink-300">
          Upload:{" "}
          <a href={`/media/${r.mediaKey}`} target="_blank" rel="noreferrer" className="underline">
            open the image
          </a>{" "}
          <span className="text-xs text-ink-400">(may be upsetting)</span>
        </p>
      ) : null}
      {r.notes.length ? (
        <ol
          className="grid gap-1.5 border-l-2 border-white/10 pl-3 text-sm"
          aria-label="Staff notes"
        >
          {r.notes.map((n, i) => (
            <li key={i}>
              <span className="font-mono text-xs text-ink-400">
                @{n.by} · {date.format(new Date(n.at))}
              </span>
              <p className="whitespace-pre-line text-ink-200">{n.body}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {r.status === "open" && !ctx.support && ownerOf(r) ? (
        <div>
          <ConfirmAction
            label="Let the AI decide"
            title="Let the AI decide this report?"
            description="It reads the report and the reported content, then dismisses it or takes the content down, like a member of staff would. You can reopen what it decides."
            action={aiDecideReport}
            payload={{ reportId: r.id }}
          />
        </div>
      ) : null}
      {r.status === "open" && !ctx.support ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-300">Notes and escalation</summary>
          <div className="mt-3 grid gap-3">
            <NoteForm reportId={r.id} />
            <EscalateForm reportId={r.id} escalated={r.escalated} />
          </div>
        </details>
      ) : null}
      {r.status === "open" ? (
        <DecisionForm
          reportId={r.id}
          allowed={ctx.support ? ["dismiss"] : allowedActions(r)}
          rule={r.reason}
          suggested={ctx.support ? null : ctx.suggested}
          canPermaban={ctx.admin}
        />
      ) : (
        <div className="grid gap-3 border-t border-white/10 pt-3 text-sm">
          <p className="text-ink-300">
            <span className="font-medium text-ink-100">
              {r.status === "dismissed" ? "Dismissed" : "Actioned"}
            </span>
            {r.handledBy === AI_USER.username
              ? " by the AI moderator"
              : r.handledBy
                ? ` by @${r.handledBy}`
                : ""}
            {r.handledAt ? ` · ${date.format(r.handledAt)} UTC` : ""}
          </p>
          <p className="whitespace-pre-line text-ink-200">{r.decision}</p>
          {r.suspended && r.profileId ? <RestoreForm profileId={r.profileId} /> : null}
          {r.handledBy === AI_USER.username && !ctx.support ? (
            <div>
              <ConfirmAction
                label="Reopen"
                title="Reopen the AI's decision?"
                description="Anything it did is undone (the page, link, fix or ban is lifted) and the report goes back to the open queue for staff to decide."
                action={reopenAiReport}
                payload={{ reportId: r.id }}
                reason={{ label: "Why is it reopened?", required: true }}
              />
            </div>
          ) : null}
        </div>
      )}
    </Glass>
  );
}

const VIEWS = {
  open: "Open",
  mine: "Mine",
  auto: "Auto-mod",
  escalated: "Escalated",
  handled: "Handled",
} as const satisfies Record<QueueView, string>;

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const me = await requireStaff();
  const support = !isModerator(me.role);
  const admin = isAdmin(me.role);
  const asked = String((await searchParams).view ?? "open");
  const views: QueueView[] = support
    ? ["open", "handled"]
    : ["open", "mine", "auto", "escalated", "handled"];
  const view = (views as string[]).includes(asked) ? (asked as QueueView) : "open";
  const [reports, counts] = await Promise.all([
    listReports(view, { contactOnly: support, me: me.id }),
    queueCounts({ contactOnly: support, me: me.id }),
  ]);
  // The ladder suggestion for each person, looked up once per person.
  const people = new Map<string, Promise<Suggested>>();
  const suggestions = await Promise.all(
    reports.map((r) => {
      const owner = ownerOf(r);
      if (support || r.status !== "open" || !owner) return null;
      const key = `${owner}:${r.reason}`;
      if (!people.has(key)) people.set(key, suggestion(owner, r.reason));
      return people.get(key)!;
    }),
  );
  const count = (v: QueueView) => (v === "handled" ? null : counts[v]);
  return (
    <>
      <PageHeader
        title={support ? "Contact messages" : "Reports"}
        description={
          support
            ? "Questions and messages sent through the contact form. Reply by email, then close them with a short note."
            : "Reports from people and from auto-mod. Claim one so others know you're on it; every decision needs a statement of reasons."
        }
      >
        <nav aria-label="Report queues" className="flex flex-wrap gap-1">
          {views.map((v) => (
            <Link
              key={v}
              href={v === "open" ? "/admin/reports" : `/admin/reports?view=${v}`}
              aria-current={view === v ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
            >
              {VIEWS[v]}
              {count(v) ? <span className="ml-1.5 text-xs text-ink-300">{count(v)}</span> : null}
            </Link>
          ))}
        </nav>
      </PageHeader>
      {admin && view === "open" && reports.length ? (
        <div>
          <ConfirmAction
            label="Let the AI decide open reports"
            title="Let the AI decide the oldest open reports?"
            description="Up to ten unclaimed reports, oldest first. Reports about staff, contact messages and anything it isn't sure about stay open for you."
            action={aiDecideOpenReports}
            payload={{}}
          />
        </div>
      ) : null}
      {!support && counts.urgent ? (
        <p role="status" className="text-sm text-danger">
          {counts.urgent} urgent {counts.urgent === 1 ? "report needs" : "reports need"} looking at
          first.
        </p>
      ) : null}
      {reports.length === 0 ? (
        <Empty>{view === "handled" ? "Nothing handled yet." : "Nothing here. Nice."}</Empty>
      ) : (
        reports.map((r, i) => (
          <ReportCard
            key={r.id}
            r={r}
            ctx={{ me: me.id, support, admin, suggested: suggestions[i] ?? null }}
          />
        ))
      )}
    </>
  );
}
