import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Glass } from "@/components/ui/glass";
import { isAdmin, isOwner } from "@/lib/roles";
import { listDecisions, type ReviewFilter } from "@/server/appeals";
import { requireModerator } from "@/server/session";
import { ReviewForm } from "../forms";
import { ActionSummary } from "../moderation-ui";
import { dateTime, Empty, PageHeader } from "../ui";

export const metadata: Metadata = { title: "Decisions" };

const FILTERS = {
  auto: "Auto-mod",
  unreviewed: "Not reviewed",
  overturned: "Overturned",
  all: "All",
} as const satisfies Record<ReviewFilter, string>;

export default async function DecisionsPage({ searchParams }: PageProps<"/admin/decisions">) {
  const me = await requireModerator();
  const asked = String((await searchParams).view ?? "auto");
  const filter = (asked in FILTERS ? asked : "auto") as ReviewFilter;
  const rows = await listDecisions(filter);
  return (
    <>
      <PageHeader
        title="Decisions"
        description="Every account action, by auto-mod or staff, gets a second pair of eyes. Overturning one reverses it, removes the strike and tells the person."
      >
        <nav aria-label="Decision filters" className="flex flex-wrap gap-1">
          {(Object.keys(FILTERS) as ReviewFilter[]).map((f) => (
            <Link
              key={f}
              href={f === "auto" ? "/admin/decisions" : `/admin/decisions?view=${f}`}
              aria-current={filter === f ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
            >
              {FILTERS[f]}
            </Link>
          ))}
        </nav>
      </PageHeader>
      {rows.length === 0 ? (
        <Empty>Nothing to review here.</Empty>
      ) : (
        rows.map(({ action: a, username, by, reviewer, appealStatus }) => {
          const ownCall = a.userId === me.id || (a.createdBy === me.id && !isOwner(me.role));
          return (
            <Glass
              key={a.id}
              as="article"
              className="grid gap-4 p-5"
              aria-label={`Decision on @${username ?? "deleted"}`}
            >
              <ActionSummary a={a} username={username} by={by} />
              {appealStatus ? (
                <p className="text-sm text-ink-300">
                  Appeal: <Badge>{appealStatus[0]!.toUpperCase() + appealStatus.slice(1)}</Badge>{" "}
                  <Link href="/admin/appeals" className="underline">
                    see appeals
                  </Link>
                </p>
              ) : null}
              {a.reviewStatus === "unreviewed" ? (
                ownCall ? (
                  <p className="border-t border-white/10 pt-3 text-sm text-ink-400">
                    {a.userId === me.id
                      ? "This decision is about you."
                      : "Your own decision: someone else reviews it."}
                  </p>
                ) : (
                  <div className="border-t border-white/10 pt-3">
                    <ReviewForm
                      id={a.id}
                      locked={a.kind === "ban" && !a.endsAt && !isAdmin(me.role)}
                    />
                  </div>
                )
              ) : (
                <p className="border-t border-white/10 pt-3 text-sm text-ink-300">
                  <Badge className={a.reviewStatus === "overturned" ? "text-danger" : undefined}>
                    {a.reviewStatus === "overturned" ? "Overturned" : "Confirmed"}
                  </Badge>{" "}
                  {reviewer ? `by @${reviewer}` : ""}
                  {a.reviewedAt ? ` · ${dateTime.format(a.reviewedAt)} UTC` : ""}
                  {a.reviewNote ? (
                    <span className="mt-1 block whitespace-pre-line text-ink-200">
                      {a.reviewNote}
                    </span>
                  ) : null}
                </p>
              )}
            </Glass>
          );
        })
      )}
    </>
  );
}
