import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { roleLabel } from "@/lib/roles";
import { listUsers, PAGE_SIZE, USER_FILTERS, type UserFilter } from "@/server/admin";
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
import { requireModerator } from "@/server/session";

import { billing } from "@/config/billing";

export const metadata: Metadata = { title: "Users" };

const LABELS: Record<UserFilter, string> = {
  all: "All",
  new: "New this week",
  prism: billing.name,
  unverified: "Unverified",
  banned: "Suspended",
  staff: "Staff",
};

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireModerator();
  const sp = await searchParams;
  const q = param(sp, "q");
  const f = param(sp, "filter");
  const filter = (USER_FILTERS as readonly string[]).includes(f) ? (f as UserFilter) : "all";
  const page = pageOf(sp);
  const { rows, total } = await listUsers({ q, filter, page });
  return (
    <>
      <PageHeader title="Users" description="Search by username, name, email or user ID." />
      {param(sp, "deleted") ? <Alert tone="success">The account was deleted.</Alert> : null}
      <FilterBar
        base="/admin/users"
        sp={sp}
        placeholder="Search name, email or UID"
        filters={USER_FILTERS.map((id) => ({ id, label: LABELS[id] }))}
        active={filter}
      />
      {rows.length === 0 ? (
        <Empty>No users match.</Empty>
      ) : (
        <Rows label="Users">
          {rows.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm"
            >
              <Link
                href={`/admin/users/${u.id}`}
                className="min-w-0 flex-1 basis-56 truncate hover:underline"
              >
                <span className="font-medium text-ink-100">@{u.username ?? "–"}</span>{" "}
                <span className="text-ink-300">{u.name}</span>
                <span className="block truncate text-xs text-ink-400">
                  <span className="tabular-nums">#{u.uid}</span> · {u.email}
                </span>
              </Link>
              <span className="flex flex-wrap gap-1">
                {roleLabel(u.role) ? <Pill tone="accent">{roleLabel(u.role)}</Pill> : null}
                {u.plan === "plus" ? (
                  <Pill>{u.planGift ? `${billing.name}, gift` : billing.name}</Pill>
                ) : null}
                {u.banned ? <Pill tone="bad">Suspended</Pill> : null}
                {!u.emailVerified ? <Pill tone="warn">Unverified</Pill> : null}
                {u.suspended ? (
                  <Pill tone="bad">Page hidden</Pill>
                ) : u.published ? (
                  <Pill tone="good">Live</Pill>
                ) : (
                  <Pill>Draft</Pill>
                )}
              </span>
              <span className="w-24 text-right text-xs text-ink-400 tabular-nums">
                {num.format(u.views ?? 0)} views
              </span>
              <span className="w-24 text-right text-xs text-ink-400">{ago(u.createdAt)}</span>
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/users" sp={sp} page={page} total={total} size={PAGE_SIZE} />
    </>
  );
}
