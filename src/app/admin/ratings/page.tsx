import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/stars";
import { RATINGS_TO_SHOW } from "@/lib/validation/rating";
import { listRatings } from "@/server/ratings";
import { requireAdmin } from "@/server/session";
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

export const metadata: Metadata = { title: "Ratings" };

const SIZE = 50;

export default async function RatingsPage({ searchParams }: PageProps<"/admin/ratings">) {
  await requireAdmin();
  const sp = await searchParams;
  const comments = param(sp, "filter") === "comments";
  const q = param(sp, "q");
  const page = pageOf(sp);
  const r = await listRatings({ page, pageSize: SIZE, comments, q });
  const most = Math.max(1, ...r.spread.map((s) => s.n));
  const missing = RATINGS_TO_SHOW - r.counted;
  return (
    <>
      <PageHeader
        title="Ratings"
        description="What members think of Refract. Ratings from the team and from banned accounts don't count in the average."
      />
      <section aria-label="Average" className="flex flex-wrap items-center gap-x-12 gap-y-6">
        <div>
          <p className="font-display text-6xl leading-none tracking-tight">
            {r.average === null ? "None yet" : r.average.toFixed(1)}
          </p>
          <p className="mt-2 text-sm text-ink-300">
            Average of {num.format(r.counted)} {r.counted === 1 ? "rating" : "ratings"}.{" "}
            {missing > 0
              ? `The homepage shows the average after ${missing} more.`
              : "Shown on the homepage."}
          </p>
        </div>
        <dl className="grid min-w-0 flex-1 basis-64 gap-1.5 sm:max-w-md">
          {r.spread.map((s) => (
            <div
              key={s.stars}
              className="grid grid-cols-[4rem_1fr_2.5rem] items-center gap-3 text-sm"
            >
              <dt className="text-ink-300">
                {s.stars} {s.stars === 1 ? "star" : "stars"}
              </dt>
              <dd className="contents">
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <span
                    className="block h-full rounded-full bg-(--accent)"
                    style={{ width: `${(s.n / most) * 100}%` }}
                  />
                </span>
                <span className="text-right text-ink-100 tabular-nums">{num.format(s.n)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <FilterBar
        base="/admin/ratings"
        sp={sp}
        placeholder="Search username or comment"
        filters={[
          { id: "all", label: "All" },
          { id: "comments", label: "With a comment" },
        ]}
        active={comments ? "comments" : "all"}
      />
      {r.rows.length === 0 ? (
        <Empty>
          {q ? "No one matches." : comments ? "No comments yet." : "Nobody has rated Refract yet."}
        </Empty>
      ) : (
        <Rows label="Ratings">
          {r.rows.map((x) => (
            <li key={x.userId} className="grid gap-1.5 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars value={x.stars} />
                <span className="sr-only">{x.stars} out of 5</span>
                <Link
                  href={`/admin/users/${x.userId}`}
                  className="rounded text-ink-100 underline-offset-4 hover:underline"
                >
                  @{x.username ?? "no username"}
                </Link>
                <span className="text-xs text-ink-400">{ago(x.updatedAt)}</span>
                {x.counted ? null : <Pill>Not counted</Pill>}
              </div>
              {x.comment ? (
                <p className="max-w-2xl break-words whitespace-pre-line text-ink-200">
                  {x.comment}
                </p>
              ) : null}
            </li>
          ))}
        </Rows>
      )}
      <Pagination base="/admin/ratings" sp={sp} page={page} total={r.total} size={SIZE} />
    </>
  );
}
