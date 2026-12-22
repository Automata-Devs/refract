import type { Metadata } from "next";
import Link from "next/link";
import { billing } from "@/config/billing";
import { limit } from "@/config/plans";
import { planOf } from "@/server/billing";
import { getCurrentProfile } from "@/server/current-page";
import { listOwnPages } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { NewPageForm, PageCard } from "./forms";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesPage() {
  const user = await requireUser();
  const [pages, current] = await Promise.all([listOwnPages(user.id), getCurrentProfile(user.id)]);
  const plan = planOf(user);
  const max = limit(plan, "profiles");
  const plusMax = limit("plus", "profiles");
  return (
    <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Pages"
        description={`Each page has its own address, links, look and analytics. You can have ${max === 1 ? "one" : `up to ${max}`}.`}
      />
      <ul
        aria-label="Your pages"
        className="grid grid-cols-[minmax(0,1fr)] divide-y divide-white/[0.09] border-y border-white/[0.09]"
      >
        {pages.map((p) => (
          <li key={p.id}>
            <PageCard
              page={{
                id: p.id,
                slug: p.slug,
                displayName: p.displayName,
                published: p.published,
                suspended: p.suspended,
                views: p.viewCount,
              }}
              current={p.id === current?.id}
              primary={p.slug === user.username}
            />
          </li>
        ))}
      </ul>
      <section aria-labelledby="new-page-heading" className="mt-6">
        <h2 id="new-page-heading" className="font-display text-3xl leading-none tracking-tight">
          New page
        </h2>
        {pages.length >= max ? (
          plan === "free" ? (
            <p className="mt-2 text-sm text-ink-400">
              Free accounts have one page. {billing.name} gives you up to {plusMax}, each with its
              own address.{" "}
              <Link href="/dashboard/billing" className="text-ink-100 underline underline-offset-2">
                Get {billing.name}
              </Link>
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-400">
              You&apos;re using all {max} pages. Delete one to make room for another.
            </p>
          )
        ) : (
          <>
            <p className="mt-1 text-sm text-ink-400">
              For a project, a band, a shop or anything that deserves its own link. It starts as a
              draft; publish it when it&apos;s ready.
            </p>
            <NewPageForm />
          </>
        )}
      </section>
    </div>
  );
}
