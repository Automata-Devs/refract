import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { legal } from "@/config/legal";

/** Shared shell for long-form legal text. Readable measure, no glass: these pages are for reading. */
export function LegalPage({
  title,
  intro,
  children,
  dated = true,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  /** Show "Last updated"; off for pages that aren't legal text. */
  dated?: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-14 pb-20 sm:px-8 sm:pt-20">
        <h1 className="font-display text-5xl leading-[0.98] tracking-tight text-balance sm:text-6xl">
          {title}
        </h1>
        {dated ? (
          <p className="mt-3 text-sm text-ink-400">Last updated {legal.lastUpdated}</p>
        ) : null}
        {intro ? <div className="mt-6 text-lg text-ink-300">{intro}</div> : null}
        <div className="legal mt-10">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** How to reach the operator: the public mailbox once there is one, else the contact form. */
export function ContactLine() {
  return legal.contactEmail ? (
    <>
      by email at <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a> or through our{" "}
      <Link href="/contact">contact form</Link>
    </>
  ) : (
    <>
      through our <Link href="/contact">contact form</Link>
    </>
  );
}
