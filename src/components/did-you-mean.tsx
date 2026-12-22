"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteHost } from "@/config/site";
import { didYouMean } from "@/lib/did-you-mean";

/** "Did you mean refractbio.cc/pricing?" on a page that doesn't exist, when there's a likely one. */
export function DidYouMean() {
  const page = didYouMean(usePathname());
  if (!page) return null;
  return (
    <p className="mb-4 text-xl leading-snug [overflow-wrap:anywhere] text-ink-100">
      Did you mean{" "}
      <Link
        href={page}
        className="font-medium text-lumen underline decoration-1 underline-offset-4 hover:decoration-2"
      >
        {siteHost}
        {page}
      </Link>
      ?
    </p>
  );
}
