import type { Metadata } from "next";
import Link from "next/link";
import { LINK_FILTERS, listLinks, PAGE_SIZE, type LinkFilter } from "@/server/admin";
import { clearLink, flagLink, scanLink } from "../actions";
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
import { requireModerator } from "@/server/session";

export const metadata: Metadata = { title: "Links" };

const LABELS: Record<LinkFilter, string> = {
  flagged: "Disabled",
  unchecked: "Not cleared yet",
  all: "All links",
};

export default async function LinksPage({ searchParams }: PageProps<"/admin/links">) {
  await requireModerator();
  const sp = await searchParams;
  const f = param(sp, "filter");
  const filter = (LINK_FILTERS as readonly string[]).includes(f) ? (f as LinkFilter) : "flagged";
  const page = pageOf(sp);
  const { rows, total } = await listLinks({ q: param(sp, "q"), filter, page });
  return (
    <>
      <PageHeader
        title="Links"
        description="Outbound links on every page. New links are scanned right away and all of them again about once a day: dangerous ones are disabled, doubtful ones go to Reports."
      />
      <FilterBar
        base="/admin/links"
        sp={sp}
        placeholder="Search by URL or title, e.g. bit.ly"
        filters={LINK_FILTERS.map((id) => ({ id, label: LABELS[id] }))}
        active={filter}
      />
      {rows.length === 0 ? (
        <Empty>{filter === "flagged" ? "No disabled links." : "No links match."}</Empty>
      ) : (
        <Rows label="Links">
          {rows.map((l) => (
            <li
              key={l.id}
              className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium text-ink-100">
                    {l.title || "(no title)"}
                  </span>
                  <Pill>{l.type}</Pill>
                  {l.safety === "flagged" ? (
                    <Pill tone="bad">Disabled</Pill>
                  ) : l.safety === "safe" ? (
                    <Pill tone="good">Checked</Pill>
                  ) : l.checkedAt ? (
                    <Pill tone="warn">Needs a look</Pill>
                  ) : (
                    <Pill tone="warn">Unscanned</Pill>
                  )}
                  {!l.visible ? <Pill>Hidden by owner</Pill> : null}
                </div>
                <p className="mt-0.5 font-mono text-xs break-all text-ink-300">{l.url}</p>
                <p className="mt-0.5 text-xs text-ink-400">
                  on{" "}
                  <Link href={`/admin/users/${l.ownerId}`} className="underline hover:text-ink-100">
                    /{l.slug}
                  </Link>{" "}
                  · {num.format(l.clicks)} clicks · updated {ago(l.updatedAt)}
                  {l.checkedAt ? <> · scanned {ago(l.checkedAt)}</> : null}
                </p>
              </div>
              <div className="flex gap-2">
                {l.safety === "flagged" ? (
                  <ConfirmAction
                    label="Re-enable"
                    title="Re-enable this link?"
                    description="It shows on the page again and the owner can edit it."
                    action={clearLink}
                    payload={{ blockId: l.id }}
                    reason={{ label: "Note (optional)", required: false }}
                  />
                ) : (
                  <>
                    <ConfirmAction
                      label="Scan now"
                      title="Scan this link?"
                      description="Opens the link from our server, follows its redirects and checks every stop. A dangerous link is disabled and its owner is told why."
                      action={scanLink}
                      payload={{ blockId: l.id }}
                    />
                    <ConfirmAction
                      label="Disable"
                      title="Disable this link?"
                      description="It disappears from the page, the redirect stops working and the owner can't edit it. They see your reason and can appeal."
                      action={flagLink}
                      payload={{ blockId: l.id }}
                      reason={{
                        label: "Statement of reasons",
                        hint: "For example: phishing page imitating a bank login.",
                        required: true,
                      }}
                      danger
                      variant="ghost"
                    />
                  </>
                )}
              </div>
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/links" sp={sp} page={page} total={total} size={PAGE_SIZE} />
    </>
  );
}
