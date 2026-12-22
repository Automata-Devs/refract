"use client";

import { usePathname } from "next/navigation";
import { siteHost } from "@/config/site";

/** The address that was opened, but only if it looks like one: never arbitrary text from a link. */
export function MissingAddress() {
  const name = usePathname().slice(1);
  if (!/^[a-z0-9._]{1,50}$/i.test(name)) return "There's no page here";
  return (
    <>
      There&apos;s no page at {siteHost}/<wbr />
      {name.toLowerCase()}
    </>
  );
}
