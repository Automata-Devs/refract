import type { Metadata } from "next";
import { Glass } from "@/components/ui/glass";
import { limit, type Plan } from "@/config/plans";
import { getCurrentProfile } from "@/server/current-page";
import { listOwnPages } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { NewPageForm, PageCard } from "./forms";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesPage() {
  const user = await requireUser();
  const [pages, current] = await Promise.all([listOwnPages(user.id), getCurrentProfile(user.id)]);
  const max = limit((user.plan ?? "free") as Plan, "profiles");
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div>
        <h1 className="font-display text-4xl tracking-tight">Pages</h1>
        <p className="mt-1 text-sm text-ink-400">
          Each page has its own address, links, look and analytics. You can have up to {max}.
        </p>
      </div>
      <ul aria-label="Your pages" className="grid grid-cols-[minmax(0,1fr)] gap-3">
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
      <Glass as="section" aria-labelledby="new-page-heading" className="p-5 sm:p-6">
        <h2 id="new-page-heading" className="font-medium">
          New page
        </h2>
        {pages.length >= max ? (
          <p className="mt-2 text-sm text-ink-400">
            You&apos;re using all {max} pages. Delete one to make room for another.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-ink-400">
              For a project, a band, a shop or anything that deserves its own link. It starts as a
              draft; publish it when it&apos;s ready.
            </p>
            <NewPageForm />
          </>
        )}
      </Glass>
    </div>
  );
}
