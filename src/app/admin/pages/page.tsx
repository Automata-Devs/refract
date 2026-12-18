import type { Metadata } from "next";
import Link from "next/link";
import { listPages, PAGE_FILTERS, PAGE_SIZE, type PageFilter } from "@/server/admin";
import { restoreReportedPage, suspendPage } from "../actions";
import { ConfirmAction } from "../forms";
import {
  ago,
  Empty,
  FilterBar,
  num,
  PageHeader,
  pageOf,
  Pagination,
  param,
  Pill,
  Rows,
} from "../ui";
import { BADGES } from "@/lib/validation/details";
import { requireModerator } from "@/server/session";

export const metadata: Metadata = { title: "Pages" };

const LABELS: Record<PageFilter, string> = {
  all: "Recently updated",
  published: "Live",
  drafts: "Drafts",
  suspended: "Hidden",
  popular: "Most viewed",
};

export default async function PagesPage({ searchParams }: PageProps<"/admin/pages">) {
  await requireModerator();
  const sp = await searchParams;
  const f = param(sp, "filter");
  const filter = (PAGE_FILTERS as readonly string[]).includes(f) ? (f as PageFilter) : "all";
  const page = pageOf(sp);
  const { rows, total } = await listPages({ q: param(sp, "q"), filter, page });
  return (
    <>
      <PageHeader title="Pages" description="Every public page. Search by username, name or bio." />
      <FilterBar
        base="/admin/pages"
        sp={sp}
        placeholder="Search pages"
        filters={PAGE_FILTERS.map((id) => ({ id, label: LABELS[id] }))}
        active={filter}
      />
      {rows.length === 0 ? (
        <Empty>No pages match.</Empty>
      ) : (
        <Rows label="Pages">
          {rows.map((p) => (
            <li
              key={p.id}
              className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/${p.slug}`}
                    target="_blank"
                    className="font-medium text-ink-100 hover:underline"
                  >
                    /{p.slug}
                  </Link>
                  <span className="truncate text-ink-300">{p.displayName}</span>
                  {p.suspendedAt ? (
                    <Pill tone="bad">Hidden</Pill>
                  ) : p.published ? (
                    <Pill tone="good">Live</Pill>
                  ) : (
                    <Pill>Draft</Pill>
                  )}
                  {p.ownerBanned ? <Pill tone="bad">Owner suspended</Pill> : null}
                  {p.badges.map((b) => (
                    <Pill key={b} tone="accent">
                      {BADGES[b].label}
                    </Pill>
                  ))}
                </div>
                {p.bio ? <p className="mt-0.5 truncate text-xs text-ink-400">{p.bio}</p> : null}
                <p className="mt-0.5 text-xs text-ink-400">
                  {num.format(p.views)} views · {p.blocks} blocks · updated {ago(p.updatedAt)} ·{" "}
                  <Link href={`/admin/users/${p.ownerId}`} className="underline hover:text-ink-100">
                    owner
                  </Link>
                </p>
              </div>
              <div className="flex gap-2">
                {p.suspendedAt ? (
                  <ConfirmAction
                    label="Restore"
                    title={`Restore /${p.slug}?`}
                    action={restoreReportedPage}
                    payload={{ profileId: p.id }}
                    reason={{ label: "Why is it restored?", required: true }}
                  />
                ) : (
                  <ConfirmAction
                    label="Hide"
                    title={`Hide /${p.slug}?`}
                    description="The page returns 404 until restored. The owner sees your reason and can appeal."
                    action={suspendPage}
                    payload={{ profileId: p.id }}
                    reason={{
                      label: "Statement of reasons",
                      hint: "Name the rule or law and the facts.",
                      required: true,
                    }}
                    danger
                    variant="ghost"
                  />
                )}
              </div>
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/pages" sp={sp} page={page} total={total} size={PAGE_SIZE} />
    </>
  );
}
