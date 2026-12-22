"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { siteHost } from "@/config/site";
import { didYouMean } from "@/lib/did-you-mean";

const never = () => () => {};

/**
 * "Did you mean refractbio.cc/pricing?" on a page that doesn't exist, when there's a likely one.
 * A prebuilt page was made before anyone's address was known, so there it waits for the browser.
 */
export function DidYouMean({ prebuilt = false }: { prebuilt?: boolean }) {
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const path = usePathname();
  const page = prebuilt && !inBrowser ? null : didYouMean(path);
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
