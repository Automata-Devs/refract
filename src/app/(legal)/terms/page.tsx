import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/legal-page";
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
        Every Refract page has a <strong>Report</strong> link, and anyone can tell us about content
        they believe is illegal or against these terms through our{" "}
        <Link href="/contact">contact form</Link>. We review reports by hand, without automated
        decision-making, and act in a timely, careful and objective way.
      </p>
      <p>If something breaks these terms or the law, we may:</p>
      <ul>
        <li>disable a single link or block;</li>
        <li>hide your page from the public while you fix it;</li>
        <li>suspend or close your account, for serious or repeated violations.</li>
      </ul>
      <p>
        We&apos;ll tell you what we did and why: which content, the facts, the rule or law it
        breaks, and how to contest it. You&apos;ll see this in your dashboard. If you disagree,
        reply through the contact form and a person will look at it again. You can also go to court.
      </p>
      <p>
        We may stop handling reports from someone who keeps sending clearly unfounded ones, and
        close accounts that keep posting clearly illegal content.
      </p>
      <p>
        We may check links against safety lists and disable links to sites known for phishing or
        malware.
      </p>

      <h2>6. Analytics</h2>
      <p>
        We show you anonymous statistics about your page. Don&apos;t try to use them, or Refract, to
        identify or track your visitors.
      </p>

      <h2>7. Price</h2>
      <p>
        Refract is free today. We may offer paid plans with extra features later. If we do,
        we&apos;ll explain the price and terms before you can buy anything, and nothing you use for
        free now will be charged without your agreement.
      </p>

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
        Refract is provided free of charge. As far as the law allows, we&apos;re not liable for
        indirect damage or lost profits, and our total liability is limited to €100. This
        doesn&apos;t limit liability for intent or gross negligence, or any rights you have that the
        law doesn&apos;t allow us to limit.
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
