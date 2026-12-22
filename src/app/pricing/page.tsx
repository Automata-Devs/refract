import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlusTag } from "@/components/plus-tag";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { billing, formatPrice, FREE_PERKS, PLUS_PERKS } from "@/config/billing";
import { inClosedBeta } from "@/config/early-access";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: `${site.name} is free. ${billing.name} adds premium effects, every font, your own media and more pages.`,
  alternates: { canonical: "/pricing" },
};

function Item({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-sm text-ink-200">
      <Check className="mt-0.5 size-4 shrink-0 text-(--accent)" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

export default function PricingPage() {
  const cta = inClosedBeta() ? "Join the waitlist" : "Create your page";
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-14 pb-20 sm:px-8 sm:pt-20">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Pricing</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-300">
          {billing.onSale
            ? `${site.name} is free, with no limit on links or visitors. ${billing.name} is for people who want their page to stand out a little more.`
            : `${billing.name} isn't on sale yet. During the beta every account gets all of it for free.`}
        </p>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <Glass
            as="section"
            aria-labelledby="free-heading"
            className="grid content-start gap-6 p-6"
          >
            <div>
              <h2 id="free-heading" className="font-medium">
                Free
              </h2>
              <p className="mt-2 font-display text-5xl leading-none tracking-tight">
                {formatPrice(0)}
              </p>
              <p className="mt-2 text-sm text-ink-400">For good. No card needed.</p>
            </div>
            <ul className="grid gap-2.5">
              <Item>One page</Item>
              {FREE_PERKS.map((p) => (
                <Item key={p}>{p}</Item>
              ))}
            </ul>
            <Link
              href="/signup"
              className={buttonClass({ variant: "glass" }, "justify-self-start")}
            >
              {cta}
            </Link>
          </Glass>

          <Glass
            as="section"
            aria-labelledby="plus-heading"
            className="grid content-start gap-6 border-(--accent)/40 p-6"
          >
            <div>
              <h2 id="plus-heading" className="flex items-center gap-2 font-medium">
                <PlusTag />
              </h2>
              <p className="mt-2 font-display text-5xl leading-none tracking-tight">
                {formatPrice(billing.price)}
                <span className="ml-1 font-sans text-base tracking-normal text-ink-400">once</span>
              </p>
              <p className="mt-2 text-sm text-ink-400">
                Pay once, keep it for good. No subscription, nothing renews.
              </p>
            </div>
            <ul className="grid gap-2.5">
              <Item>Everything in Free</Item>
              {PLUS_PERKS.map((p) => (
                <Item key={p.title}>
                  <span className="font-medium text-ink-100">{p.title}.</span> {p.body}
                </Item>
              ))}
            </ul>
            <Link
              href={billing.onSale ? "/dashboard/billing" : "/signup"}
              className={buttonClass({}, "justify-self-start")}
            >
              {billing.onSale ? `Get ${billing.name}` : cta}
            </Link>
          </Glass>
        </div>

        <div className="mt-12 grid max-w-2xl gap-4 text-sm text-ink-300">
          <p>
            Prices include VAT where it applies. Payments are handled by Polar, our merchant of
            record, so {site.name} never sees your card. If a purchase is refunded, your page stays
            up with the free look, and your settings come back if you buy {billing.name} again.
          </p>
          <p>
            Questions about billing?{" "}
            <Link href="/contact" className="text-ink-100 underline underline-offset-2">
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
