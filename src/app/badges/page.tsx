import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCatalogue } from "@/components/profile/badge-catalogue";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { buttonClass } from "@/components/ui/button";
import { inClosedBeta, inEarlyAccess } from "@/config/early-access";

export const metadata: Metadata = {
  title: "Badges",
  description: "Every Refract badge, what it means and how to get it.",
  alternates: { canonical: "/badges" },
};

export default function BadgesPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[84rem] flex-1 px-5 pt-14 pb-20 sm:px-8 sm:pt-20">
        <h1 className="font-display text-5xl leading-[0.95] tracking-tight sm:text-7xl">Badges</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-300">
          Badges sit next to your name on your page. Some come with a role on the team, some are
          given out by hand and the rest you earn on your own. You choose which ones to show.
        </p>
        <p className="mt-3 text-sm text-ink-300">
          Want the Verified check, or to join the team?{" "}
          <Link href="/dashboard/apply" className="text-ink-100 underline underline-offset-2">
            Apply from your dashboard
          </Link>
          .
        </p>
        {inEarlyAccess() ? (
          <p className="mt-6 flex flex-wrap items-center gap-3 text-sm text-ink-300">
            {inClosedBeta()
              ? "Refract is in closed beta: everyone who gets in now keeps the Early supporter badge for good."
              : "Refract is in early access: sign up now and you get the Early supporter badge for good."}
            <Link href="/signup" className={buttonClass({ size: "sm" })}>
              {inClosedBeta() ? "Join the waitlist" : "Get started"}
            </Link>
          </p>
        ) : null}
        <div className="mt-12">
          <BadgeCatalogue />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
