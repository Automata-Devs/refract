import type { Metadata } from "next";
import { inClosedBeta } from "@/config/early-access";
import { Alert } from "@/components/ui/alert";
import { listWaitlist, WAITLIST_FILTERS, type WaitlistFilter } from "@/server/invites";
import { requireAdmin } from "@/server/session";
import { removeWaitlistEntry } from "../actions";
import { SendInviteButton } from "../beta-forms";
import { ConfirmAction } from "../forms";
import { ago, Empty, FilterBar, PageHeader, pageOf, Pagination, param, Pill, Rows } from "../ui";

export const metadata: Metadata = { title: "Waitlist" };

const LABELS: Record<WaitlistFilter, string> = {
  waiting: "Waiting",
  invited: "Invited",
  all: "All",
};
const SIZE = 50;

export default async function WaitlistPage({ searchParams }: PageProps<"/admin/waitlist">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = param(sp, "q");
  const f = param(sp, "filter");
  const filter = (WAITLIST_FILTERS as readonly string[]).includes(f)
    ? (f as WaitlistFilter)
    : "waiting";
  const page = pageOf(sp);
  const { rows, total } = await listWaitlist({ q, filter, page, pageSize: SIZE });
  return (
    <>
      <PageHeader
        title="Waitlist"
        description="People waiting for a closed-beta invite, oldest first. Sending one makes a single-use code that lasts 30 days."
      />
      {!inClosedBeta() ? (
        <Alert tone="info">Sign-ups are open, so nobody needs an invite right now.</Alert>
      ) : null}
      <FilterBar
        base="/admin/waitlist"
        sp={sp}
        placeholder="Search email or username"
        filters={WAITLIST_FILTERS.map((id) => ({ id, label: LABELS[id] }))}
        active={filter}
      />
      {rows.length === 0 ? (
        <Empty>{filter === "waiting" && !q ? "Nobody is waiting." : "No one matches."}</Empty>
      ) : (
        <Rows label="Waitlist">
          {rows.map((w) => (
            <li
              key={w.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm"
            >
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate text-ink-100">{w.email}</p>
                <p className="truncate font-mono text-xs text-ink-400">
                  {w.username ? `wants @${w.username} · ` : ""}joined {ago(w.createdAt)}
                </p>
              </div>
              {w.invitedAt ? (
                <Pill tone="good">Invited {ago(w.invitedAt)}</Pill>
              ) : (
                <Pill tone="warn">Waiting</Pill>
              )}
              <div className="flex flex-wrap items-start gap-2">
                {w.invitedAt ? null : <SendInviteButton id={w.id} />}
                <ConfirmAction
                  label="Remove"
                  title={`Remove ${w.email} from the waitlist?`}
                  description="Their email is deleted. An invite already sent keeps working."
                  action={removeWaitlistEntry}
                  payload={{ id: w.id }}
                  variant="ghost"
                  danger
                />
              </div>
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/waitlist" sp={sp} page={page} total={total} size={SIZE} />
    </>
  );
}
