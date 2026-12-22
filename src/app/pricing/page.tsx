import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PrismDemo } from "@/components/site/prism-demo";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { buttonClass } from "@/components/ui/button";
import { billing, formatPrice } from "@/config/billing";
import { inClosedBeta } from "@/config/early-access";
import { can, historyLabel, limit } from "@/config/plans";
import { site } from "@/config/site";
import { FREE_FONTS, plusFeaturesIn } from "@/lib/plus";
import { TEMPLATES } from "@/lib/themes";
import { FONTS, LAYOUTS } from "@/lib/validation/theme";

export const metadata: Metadata = {
  title: "Pricing",
  description: `${site.name} is free. ${billing.name} adds premium effects, every font, your own media and more pages.`,
  alternates: { canonical: "/pricing" },
};

type Cell = ReactNode | boolean;

/** Every number comes from the plan settings the app itself uses. */
const ROWS: [string, Cell, Cell][] = [
  ["Pages", limit("free", "profiles"), limit("plus", "profiles")],
  ["Links and blocks on a page", limit("free", "blocks"), limit("plus", "blocks")],
  ["Visitors", "No limit", "No limit"],
  ["Layouts", LAYOUTS.length, LAYOUTS.length],
  ["Templates", TEMPLATES.filter((t) => !plusFeaturesIn(t.full).length).length, TEMPLATES.length],
  ["Fonts", FREE_FONTS.length, FONTS.length],
  ["Passwords, schedules and click limits on links", true, true],
  ["Analytics history", historyLabel("free"), historyLabel("plus")],
  ["Download your analytics", can("free", "analyticsExport"), can("plus", "analyticsExport")],
  ["Keep a page out of search engines", true, true],
  [
    "Your own share title, text and picture",
    can("free", "sharePreview"),
    can("plus", "sharePreview"),
  ],
  ["Lock a whole page with a password", can("free", "pageLock"), can("plus", "pageLock")],
  ["QR code and share picture", true, true],
  ["Cursors, trails, particles and name effects", can("free", "plusLook"), can("plus", "plusLook")],
  ["Your own background, banner and music", can("free", "plusLook"), can("plus", "plusLook")],
  [
    "Longest address",
    `${limit("free", "usernameLength")} characters`,
    `${limit("plus", "usernameLength")} characters`,
  ],
  [`Hide the ${site.name} badge`, can("free", "removeBranding"), can("plus", "removeBranding")],
];

function Value({ value }: { value: Cell }) {
  if (typeof value !== "boolean") return <>{value}</>;
  const Icon = value ? Check : Minus;
  return (
    <>
      <Icon className={value ? "size-5 text-(--accent)" : "size-5 text-ink-400"} aria-hidden />
      <span className="sr-only">{value ? "Included" : "Not included"}</span>
    </>
  );
}

export default function PricingPage() {
  const cta = inClosedBeta() ? "Join the waitlist" : "Create your page";
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[84rem] flex-1 px-5 pt-14 pb-24 sm:px-8 sm:pt-20">
        <h1 className="max-w-4xl font-display text-5xl leading-[0.95] tracking-tight text-balance sm:text-7xl">
          {billing.onSale ? `Free. Or ${formatPrice(billing.price)}, once.` : "Free, all of it"}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-pretty text-ink-300">
          {billing.onSale
            ? `A free page is a finished page. ${billing.name} is a single payment for people who want more show, or more than one page. There is no subscription, so nothing renews.`
            : `${billing.name} isn't on sale yet. During the beta every account gets all of it for free.`}
        </p>

        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-16 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-20">
          <div>
            <table className="w-full text-left">
              <caption className="sr-only">What each plan includes</caption>
              <thead>
                <tr className="align-bottom">
                  <td />
                  <th scope="col" className="w-[24%] pb-5 pl-3 font-normal">
                    <span className="block text-sm text-ink-300">Free</span>
                    <span className="font-display text-3xl leading-none tracking-tight sm:text-5xl">
                      {formatPrice(0)}
                    </span>
                  </th>
                  <th scope="col" className="w-[30%] pb-5 pl-3 font-normal">
                    <span className="block text-sm text-ink-300">{billing.name}</span>
                    <span className="font-display text-3xl leading-none tracking-tight sm:text-5xl">
                      {formatPrice(billing.price)}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([label, free, plus]) => (
                  <tr key={label} className="border-t border-white/10">
                    <th scope="row" className="py-3.5 pr-2 font-normal text-ink-200">
                      {label}
                    </th>
                    <td className="py-3.5 pl-3 text-ink-300">
                      <Value value={free} />
                    </td>
                    <td className="py-3.5 pl-3">
                      <Value value={plus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass({ size: "lg" })}>
                {cta}
              </Link>
              {billing.onSale ? (
                <Link
                  href="/dashboard/billing"
                  className={buttonClass({ size: "lg", variant: "glass" })}
                >
                  Get {billing.name}
                </Link>
              ) : null}
            </div>
          </div>
          <PrismDemo name={billing.name} />
        </div>

        <div className="mt-16 grid max-w-2xl gap-4 text-pretty text-ink-300">
          <p>
            Prices include VAT where it applies. Payments are handled by Polar, our merchant of
            record, so {site.name} never sees your card. If a purchase is refunded, your page stays
            up with the free look, and your settings come back if you buy {billing.name} again.
          </p>
          <p>
            Questions about billing?{" "}
            <Link href="/contact" className="text-ink-100 underline underline-offset-4">
              Get in touch
            </Link>
            .
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
