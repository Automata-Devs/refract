import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/legal-page";
import { billing, formatPrice } from "@/config/billing";
import { inClosedBeta, inEarlyAccess } from "@/config/early-access";
import { legal } from "@/config/legal";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The rules for using Refract.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      intro={
        <p>
          These terms are the agreement between you and {legal.operator} for using Refract.
          We&apos;ve kept them as short and plain as we can.
        </p>
      }
    >
      <h2>1. Using Refract</h2>
      <p>
        You must be at least {legal.minimumAge} years old to create an account. By creating one, you
        agree to these terms and to our <Link href="/privacy">privacy policy</Link>. Visitors who
        only view Refract pages don&apos;t need an account.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>Give a real email address and keep your password to yourself.</li>
        <li>You&apos;re responsible for what happens under your account.</li>
        <li>
          Usernames are first come, first served. We may change or take back a username that
          impersonates someone, infringes a trademark or misleads visitors.
        </li>
      </ul>

      <h2>3. Your content</h2>
      <p>
        You keep all rights to what you put on your page. You give us the permission we need to
        host, store, display and process it to run Refract, for as long as it&apos;s on the service.
        Published pages are public, and anyone can see and share them.
      </p>
      <p>
        You&apos;re responsible for your content and the links you add, and you confirm you have the
        right to use them.
      </p>

      <h2>4. What&apos;s not allowed</h2>
      <p>Don&apos;t use Refract for, or link to:</p>
      <ul>
        <li>anything illegal, including child sexual abuse material and terrorist content;</li>
        <li>phishing, malware, scams, fake giveaways or other deception;</li>
        <li>impersonating a person, brand or organisation;</li>
        <li>
          harassment, threats, hate based on protected characteristics, or sharing someone&apos;s
          private information;
        </li>
        <li>sexually explicit content shown on your page;</li>
        <li>infringing someone else&apos;s copyright, trademark or other rights;</li>
        <li>spam, or pages made in bulk to manipulate search results or other services.</li>
      </ul>
      <p>
        Don&apos;t interfere with the service either: no getting around limits, scraping at scale,
        automated sign-ups or attacking our systems. If you find a security issue, please report it
        responsibly.
      </p>

      <h2>5. Reports and moderation</h2>
      <p>
        Our <Link href="/rules">community rules</Link> explain what&apos;s allowed in plain words.
        Every Refract page and message has a <strong>Report</strong> button, and anyone can tell us
        about content they believe is illegal or against these terms through our{" "}
        <Link href="/contact">report form</Link>. Reports are reviewed by our staff team.
      </p>
      <p>
        <strong>Automatic checks.</strong> When you save a page, send a message or upload an image,
        it&apos;s checked automatically. Clear violations, such as slurs, known scam or malware
        links and sexual images, are refused before they&apos;re posted, and we tell you why.
        Content that might break the rules is saved and queued for a person to review. Repeated
        attempts to post refused content can lead to an automatic warning, which a member of staff
        then reviews. Reports and appeals are decided by our AI moderator, which can give warnings
        and bans of up to 30 days; our staff check its decisions and can change them. Permanent bans
        are only ever decided by a person.
      </p>
      <p>If something breaks these terms or the law, we may:</p>
      <ul>
        <li>remove a message, disable a link or hide your page;</li>
        <li>give your account a warning;</li>
        <li>ban your account for 1, 3, 7 or 30 days, or permanently.</li>
      </ul>
      <p>
        Each warning or ban is a strike. Strikes from the last 12 months move you up a ladder:
        warning, 1-day ban, 3-day ban, 7-day ban, 30-day ban, then a permanent ban. Serious
        violations (illegal content, malware, phishing, violence) start higher up the ladder, and
        content that endangers children ends the account at once. While banned you can sign in to
        read the notice and appeal, but your pages are hidden and you can&apos;t use the rest of
        Refract.
      </p>
      <p>
        We&apos;ll tell you what we did and why: the content, the facts, the rule or law it breaks
        and how to contest it. You&apos;ll see this when you next sign in and under{" "}
        <Link href="/moderation">Account status</Link>. You can appeal each decision once, within 30
        days. Our AI moderator answers most appeals, and our staff can reopen its answer; appeals
        against permanent bans are decided by an admin. You can also go to court.
      </p>
      <p>
        We may stop handling reports from someone who keeps sending clearly unfounded ones, and
        close accounts that keep posting clearly illegal content.
      </p>

      <h2>6. Analytics</h2>
      <p>
        We show you anonymous statistics about your page. Don&apos;t try to use them, or Refract, to
        identify or track your visitors.
      </p>

      <h2>7. Price</h2>
      {billing.onSale ? (
        <>
          <p>
            Refract is free to use. {billing.name} is an optional subscription with extra features,
            listed on the <Link href="/pricing">pricing page</Link>, for{" "}
            {formatPrice(billing.monthly)} a month or {formatPrice(billing.yearly)} a year.
          </p>
          <p>
            {billing.name} is sold by Polar (polar.sh), our merchant of record. You buy it from
            Polar under its terms, Polar charges your card and handles tax and invoices, and we
            never see your card details. The subscription renews automatically until you cancel. You
            can cancel any time from Billing in your dashboard; you keep {billing.name} until the
            end of the period you paid for. Your legal rights, including any right to withdraw, are
            explained at checkout.
          </p>
          <p>
            If {billing.name} ends, your account moves to the free plan: your pages stay up with the
            free look, extra pages stay but you can&apos;t add new ones, and your settings come back
            if you subscribe again. If we close your account for breaking these terms, any unused
            time isn&apos;t refunded unless the law requires it. We&apos;ll tell you at least 30
            days before a price change, and you can cancel before it applies.
          </p>
        </>
      ) : (
        <p>
          Refract is free today. We may offer paid plans with extra features later. If we do,
          we&apos;ll explain the price and terms before you can buy anything, and nothing you use
          for free now will be charged without your agreement.
        </p>
      )}

      <h2>8. The service</h2>
      <p>
        Refract is new and still changing. We work to keep it running and your data safe, but we
        can&apos;t promise it will always be available or free of errors. We may change or stop
        features; if we stop the service altogether, we&apos;ll give you reasonable notice and a way
        to export your data.
      </p>
      {inEarlyAccess() ? (
        <p>
          Refract is currently in early access
          {inClosedBeta()
            ? ", a closed beta: new accounts need an invite, which we hand out from the waitlist and our community at our discretion. Joining the waitlist doesn't guarantee an invite."
            : ", a public beta."}{" "}
          Features may change or move while we finish it, and we&apos;re glad to hear what works and
          what doesn&apos;t.
        </p>
      ) : null}
      <p>
        Badges, including the Early supporter badge, are decoration only: they have no money value
        and can&apos;t be transferred. Badges that come with a staff role end with the role, and we
        may remove a badge from an account that breaks these terms.
      </p>

      <h2>9. Ending the agreement</h2>
      <p>
        You can delete your account at any time in Settings; your data is then deleted as described
        in the privacy policy. We may end the agreement if you seriously or repeatedly break these
        terms, and we&apos;ll tell you why.
      </p>

      <h2>10. Liability</h2>
      <p>
        {billing.onSale
          ? "As far as the law allows, we're not liable for indirect damage or lost profits, and our total liability is limited to €100 or what you paid us in the last 12 months, whichever is more."
          : "Refract is provided free of charge. As far as the law allows, we're not liable for indirect damage or lost profits, and our total liability is limited to €100."}{" "}
        This doesn&apos;t limit liability for intent or gross negligence, or any rights you have
        that the law doesn&apos;t allow us to limit.
      </p>

      <h2>11. Changes to these terms</h2>
      <p>
        If we change these terms in a way that matters to you, we&apos;ll tell you at least 30 days
        in advance in your dashboard. If you don&apos;t agree, you can delete your account before
        the change takes effect.
      </p>

      <h2>12. Law and disputes</h2>
      <p>
        These terms are governed by the law of {legal.governingLaw}. If you&apos;re a consumer, you
        keep the protection of the mandatory rules of the country where you live, and you can also
        go to the courts there.
      </p>

      <h2>13. Contact</h2>
      <p>
        Questions about these terms? Reach us <ContactLine />.
      </p>
    </LegalPage>
  );
}
