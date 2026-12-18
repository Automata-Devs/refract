import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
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
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-6 sm:px-8">
        <Link href="/" aria-label="Refract home">
          <Logo />
        </Link>
        <nav aria-label="Legal" className="flex gap-4 text-sm text-ink-400">
          <Link href="/terms" className="hover:text-ink-100">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-ink-100">
            Privacy
          </Link>
          <Link href="/cookies" className="hover:text-ink-100">
            Cookies
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-6 pb-20 sm:px-8">
        <h1 className="font-display text-5xl tracking-tight">{title}</h1>
        {dated ? (
          <p className="mt-3 text-sm text-ink-400">Last updated {legal.lastUpdated}</p>
        ) : null}
        {intro ? <div className="mt-6 text-lg text-ink-300">{intro}</div> : null}
        <div className="legal mt-10">{children}</div>
      </main>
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
