import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Glass } from "@/components/ui/glass";
import { lighterThan } from "@/lib/moderation";
import { isAdmin, isOwner } from "@/lib/roles";
import { listAppeals } from "@/server/appeals";
import { requireModerator } from "@/server/session";
import { AI_USER } from "@/lib/ai-judge";
import { reopenAiAppeal } from "../actions";
import { AppealDecisionForm, ConfirmAction } from "../forms";
import { ActionSummary } from "../moderation-ui";
import { dateTime, Empty, PageHeader } from "../ui";

export const metadata: Metadata = { title: "Appeals" };

const OUTCOME = {
  upheld: "Upheld",
  reduced: "Reduced",
  overturned: "Overturned",
  pending: "Pending",
};

export default async function AppealsPage({ searchParams }: PageProps<"/admin/appeals">) {
  const me = await requireModerator();
  const view = (await searchParams).view === "decided" ? "decided" : "pending";
  const appeals = await listAppeals(view);
  const tab = (v: "pending" | "decided", label: string) => (
    <Link
      href={v === "pending" ? "/admin/appeals" : "/admin/appeals?view=decided"}
      aria-current={view === v ? "page" : undefined}
      className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
    >
      {label}
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Appeals"
        description="People asking us to look again. The AI moderator answers most appeals as they arrive; you can reopen any of its decisions. Appeals against permanent bans wait for an admin."
      >
        <nav aria-label="Appeals" className="flex gap-1">
          {tab("pending", "Waiting")}
          {tab("decided", "Decided")}
        </nav>
      </PageHeader>
      {appeals.length === 0 ? (
        <Empty>{view === "pending" ? "No appeals waiting." : "No appeals decided yet."}</Empty>
      ) : (
        appeals.map((a) => {
          // The owner can answer appeals on their own decisions; everyone else hands them on.
          const own = a.userId === me.id || (a.action.createdBy === me.id && !isOwner(me.role));
          return (
            <Glass
              key={a.id}
              as="article"
              className="grid gap-4 p-5"
              aria-label={`Appeal from @${a.username ?? "deleted"}`}
            >
              <ActionSummary a={a.action} username={a.username} by={a.actionBy} />
              <figure className="grid gap-1 border-t border-white/10 pt-3">
                <figcaption className="text-xs text-ink-400">
                  Their appeal · {dateTime.format(a.createdAt)} UTC
                </figcaption>
                <blockquote className="text-sm break-words whitespace-pre-line text-ink-100">
                  {a.body}
                </blockquote>
              </figure>
              {a.status === "pending" ? (
                own ? (
                  <p className="text-sm text-ink-400">
                    {a.userId === me.id
                      ? "This is your own appeal."
                      : "You made the original decision, so another member of staff has to answer this."}
                  </p>
                ) : (
                  <AppealDecisionForm
                    id={a.id}
                    options={lighterThan(a.action)}
                    permanent={a.action.kind === "ban" && !a.action.endsAt}
                    canChangePermanent={isAdmin(me.role)}
                  />
                )
              ) : (
                <div className="grid gap-1 border-t border-white/10 pt-3 text-sm">
                  <p>
                    <Badge>{OUTCOME[a.status]}</Badge>{" "}
                    <span className="text-ink-400">
                      {a.decider === AI_USER.username
                        ? "by the AI moderator"
                        : a.decider
                          ? `by @${a.decider}`
                          : ""}
                      {a.decidedAt ? ` · ${dateTime.format(a.decidedAt)} UTC` : ""}
                    </span>
                  </p>
                  <p className="whitespace-pre-line text-ink-200">{a.decision}</p>
                  {a.decider === AI_USER.username ? (
                    <div className="mt-2">
                      <ConfirmAction
                        label="Reopen"
                        title="Reopen the AI's decision on this appeal?"
                        description={
                          a.status === "overturned"
                            ? "The AI accepted this appeal. Reopening puts the original decision back in force until staff decide the appeal again."
                            : "The appeal goes back to the waiting list for staff to decide."
                        }
                        action={reopenAiAppeal}
                        payload={{ id: a.id }}
                        reason={{ label: "Why is it reopened?", required: true }}
                      />
                    </div>
                  ) : null}
                </div>
              )}
            </Glass>
          );
        })
      )}
    </>
  );
}
