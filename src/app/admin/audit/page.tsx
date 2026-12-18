import type { Metadata } from "next";
import Link from "next/link";
import { isStaff } from "@/lib/roles";
import { listAudit, PAGE_SIZE } from "@/server/admin";
import {
  dateTime,
  Empty,
  FilterBar,
  PageHeader,
  pageOf,
  Pagination,
  param,
  Pill,
  Rows,
} from "../ui";
import { requireAdmin } from "@/server/session";

export const metadata: Metadata = { title: "Audit log" };

const PRESETS = [
  { id: "", label: "Everything" },
  { id: "admin.", label: "Staff actions" },
  { id: "moderation.", label: "Report decisions" },
  { id: "media.", label: "Uploads" },
  { id: "profile.", label: "Badges" },
  { id: "invite.", label: "Invites" },
  { id: "waitlist.", label: "Waitlist" },
];

/** Metadata is shown key by key; it never holds secrets (see server/audit.ts). */
function Meta({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (entries.length === 0) return null;
  return (
    <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-400">
      {entries.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="inline">{k}: </dt>
          <dd className="inline break-words text-ink-300">
            {typeof v === "string" ? v : JSON.stringify(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const action = param(sp, "action");
  const page = pageOf(sp);
  const { rows, total } = await listAudit({ action, actor: param(sp, "actor"), page });
  return (
    <>
      <PageHeader title="Audit log" description="Security-relevant actions, kept for 12 months." />
      <FilterBar
        base="/admin/audit"
        sp={sp}
        placeholder="Filter by who did it (username)"
        searchKey="actor"
      />
      <nav aria-label="Action type" className="-mt-3 flex flex-wrap gap-1">
        {PRESETS.map((p) => {
          const q = new URLSearchParams();
          if (p.id) q.set("action", p.id);
          if (param(sp, "actor")) q.set("actor", param(sp, "actor"));
          return (
            <Link
              key={p.id}
              href={`/admin/audit${q.size ? `?${q}` : ""}`}
              aria-current={action === p.id ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
            >
              {p.label}
            </Link>
          );
        })}
      </nav>
      {rows.length === 0 ? (
        <Empty>Nothing recorded.</Empty>
      ) : (
        <Rows label="Audit entries">
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-ink-100">{r.action}</span>
                {isStaff(r.actorRole) ? <Pill tone="accent">staff</Pill> : null}
                <span className="text-ink-300">
                  {r.actorId ? (
                    <Link href={`/admin/users/${r.actorId}`} className="hover:underline">
                      @{r.actor ?? "?"}
                    </Link>
                  ) : (
                    "deleted user"
                  )}
                </span>
                {r.targetType ? (
                  <span className="font-mono text-xs text-ink-400">
                    {r.targetType === "user" && r.targetId ? (
                      <Link href={`/admin/users/${r.targetId}`} className="hover:underline">
                        user:{r.targetId.slice(0, 12)}
                      </Link>
                    ) : (
                      `${r.targetType}:${(r.targetId ?? "").slice(0, 24)}`
                    )}
                  </span>
                ) : null}
                <span className="ml-auto text-xs text-ink-400">
                  {dateTime.format(r.createdAt)} UTC
                </span>
              </div>
              <Meta data={r.metadata} />
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/audit" sp={sp} page={page} total={total} size={PAGE_SIZE} />
    </>
  );
}
