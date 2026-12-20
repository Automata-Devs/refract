import { Check, CircleAlert, PartyPopper } from "lucide-react";
import type { Metadata } from "next";
import { PlusTag } from "@/components/plus-tag";
import { Glass } from "@/components/ui/glass";
import { billing, formatPrice, PLUS_PERKS } from "@/config/billing";
import { billingActive, billingOf, entitles, planOf } from "@/server/billing";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { CheckoutButtons, PortalButton } from "./buttons";

export const metadata: Metadata = { title: "Billing" };

/** "on 3 March 2027", or a fallback while Polar hasn't sent the period yet. */
const when = (d: Date | null) =>
  d
    ? `on ${d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
    : "at the end of this period";

function Perks() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {PLUS_PERKS.map((p) => (
        <li key={p.title} className="flex gap-2.5">
          <Check className="mt-0.5 size-4 shrink-0 text-(--accent)" aria-hidden />
          <span>
            <span className="block text-sm font-medium text-ink-100">{p.title}</span>
            <span className="block text-sm text-ink-400">{p.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function BillingPage({ searchParams }: PageProps<"/dashboard/billing">) {
  const user = await requireUser();
  const { checkout_id: checkoutId } = await searchParams;

  if (!billingActive()) {
    return (
      <div className="grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
        <PageHeader eyebrow="Account" title="Billing" />
        <Glass as="section" className="grid gap-5 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 font-medium">
              <PlusTag /> isn&rsquo;t on sale yet
            </h2>
            <p className="mt-1.5 text-sm text-ink-400">
              During the beta every account gets everything below for free. We&rsquo;ll let you know
              before anything changes.
            </p>
          </div>
          <Perks />
        </Glass>
      </div>
    );
  }

  const plan = planOf(user);
  const { gift, subscriptions } = await billingOf(user.id);
  const live = subscriptions.find((s) => entitles(s.status));
  const hasHistory = subscriptions.length > 0;

  return (
    <div className="grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Account"
        title="Billing"
        description={`Payments are handled by Polar, our merchant of record. ${billing.name} never sees your card.`}
      />

      {checkoutId && plan === "free" ? (
        <p
          role="status"
          className="flex gap-2.5 rounded-xl border border-(--accent)/30 bg-(--accent)/[0.07] px-4 py-3 text-sm text-ink-200"
        >
          <PartyPopper className="mt-0.5 size-4 shrink-0 text-(--accent)" aria-hidden />
          Thanks! Your payment went through. {billing.name} switches on within a minute: refresh
          this page if it hasn&rsquo;t yet.
        </p>
      ) : null}

      {live?.status === "past_due" ? (
        <p
          role="alert"
          className="flex gap-2.5 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm text-ink-200"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-signal" aria-hidden />
          Your last payment didn&rsquo;t go through. Update your card in billing to keep{" "}
          {billing.name}.
        </p>
      ) : null}

      <Glass as="section" aria-labelledby="plan-heading" className="grid gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
              Your plan
            </p>
            <h2 id="plan-heading" className="mt-1 font-display text-3xl tracking-tight">
              {plan === "plus" ? billing.name : "Free"}
            </h2>
            <p className="mt-1.5 text-sm text-ink-400">
              {live
                ? `${live.interval === "year" ? formatPrice(billing.yearly) + " a year" : formatPrice(billing.monthly) + " a month"}. ${
                    live.cancelAtPeriodEnd
                      ? `Cancelled: it ends ${when(live.currentPeriodEnd)}.`
                      : `Renews ${when(live.currentPeriodEnd)}.`
                  }`
                : gift
                  ? `A gift from the ${billing.name.replace(/\+$/, "")} team. Enjoy!`
                  : "One page, with the core look. Everything else is free too."}
            </p>
          </div>
          {live || hasHistory ? (
            <PortalButton label={live ? "Manage billing" : "Invoices"} />
          ) : null}
        </div>

        {plan === "free" ? (
          <div className="grid gap-5 border-t border-white/[0.06] pt-5">
            <div>
              <h3 className="flex items-center gap-2 font-medium">
                Get <PlusTag />
              </h3>
              <p className="mt-1 text-sm text-ink-400">
                {formatPrice(billing.monthly)} a month, or {formatPrice(billing.yearly)} a year (two
                months free). Cancel any time; you keep it until the period ends.
              </p>
            </div>
            <Perks />
            <CheckoutButtons
              monthly={formatPrice(billing.monthly)}
              yearly={formatPrice(billing.yearly)}
            />
          </div>
        ) : (
          <div className="border-t border-white/[0.06] pt-5">
            <Perks />
          </div>
        )}
      </Glass>
    </div>
  );
}
