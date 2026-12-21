import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import {
  APPEAL_DAYS,
  ACCOUNT_ACTIONS,
  LADDER,
  RULE_TEXT,
  SEVERE,
  STRIKE_WINDOW_DAYS,
  ZERO_TOLERANCE,
} from "@/lib/moderation";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";

export const metadata: Metadata = {
  title: "Community rules",
  description:
    "What's allowed on Refract, how automatic checks and our staff team enforce it, and how to appeal.",
  alternates: { canonical: "/rules" },
};

export default function RulesPage() {
  const severe = SEVERE.map((r) => REPORT_REASONS[r]);
  return (
    <LegalPage
      title="Community rules"
      dated={false}
      intro={
        <p>
          Refract is for everyone, including younger creators. These rules apply to pages, links,
          names, bios, uploads and messages. They&apos;re the same rules our tools and staff use, so
          there are no hidden ones.
        </p>
      }
    >
      <h2>The rules</h2>
      <ul>
        {(Object.keys(REPORT_REASONS) as ReportReason[])
          .filter((r) => r !== "other")
          .map((r) => (
            <li key={r}>
              <strong>{REPORT_REASONS[r]}.</strong> {RULE_TEXT[r]}
            </li>
          ))}
      </ul>

      <h2 id="automatic">Automatic checks</h2>
      <p>
        When you save something, Refract checks it first. Clear problems, like slurs, known scam or
        IP-logger links and look-alike login pages, are blocked straight away and you&apos;re told
        why, so you can fix it. Things we&apos;re unsure about are saved but sent to our staff team
        to look at. A computer never bans anyone on its first try: repeated attempts to post
        something that was blocked can lead to a warning, and a person reviews every automatic
        decision.
      </p>
      <p>
        Links are compared with lists of known phishing and malware sites from Cloudflare and
        Google. We also open the links on pages from our own server, when they&apos;re added and
        about once a day, to see where they lead. A link that turns out to be dangerous is switched
        off and you&apos;re told why; that isn&apos;t a strike, and you can appeal. Text and images
        can be checked by an AI model run by Cloudflare that doesn&apos;t keep what it sees. Read
        more in our <Link href="/privacy#moderation">privacy policy</Link>.
      </p>

      <h2 id="ai-moderator">Our AI moderator</h2>
      <p>
        Reports and appeals are decided by Refract&apos;s AI moderator as soon as they arrive. It
        reads the report or appeal and the content it&apos;s about, and applies these rules and the
        strike ladder below, up to a 30-day ban. Every decision it makes says so. Our staff check
        its decisions and can change any of them. It never bans anyone permanently, and it
        doesn&apos;t decide appeals against permanent bans: an admin does.
      </p>

      <h2 id="strikes">Strikes</h2>
      <p>
        Breaking a rule gives your account a strike. Each strike in the last {STRIKE_WINDOW_DAYS}{" "}
        days moves you one step up this ladder:
      </p>
      <ol>
        {LADDER.map((a) => (
          <li key={a}>{ACCOUNT_ACTIONS[a].label}</li>
        ))}
      </ol>
      <p>
        Serious rules ({severe.join(", ").toLowerCase()}) skip the first two steps.{" "}
        {ZERO_TOLERANCE.length
          ? "Anything that endangers children ends the account at once."
          : null}{" "}
        Small problems may only have the content removed, without a strike.
      </p>
      <p id="fixes">
        If your username, display name, bio, avatar, banner or background breaks the rules, we may
        change or remove just that part: a username becomes a neutral one like user_4f9k2a, a
        display name goes back to your username. Our AI check does this for names and bios too. It
        isn&apos;t a strike. You&apos;ll see a notice saying what changed and why, staff review
        every automatic change, and if it&apos;s overturned on review or appeal we put it back.
      </p>
      <p>
        When we act on your account you&apos;ll see a notice the next time you sign in, with the
        rule, the reason, what we saw and when a ban ends. You can find all of it later under{" "}
        <Link href="/moderation">Account status</Link>.
      </p>

      <h2 id="appeals">Appeals</h2>
      <p>
        Think we got it wrong? You can appeal each decision once, within {APPEAL_DAYS} days, from
        the notice or your account status page. Most appeals are answered by our AI moderator, and
        our staff can reopen its answer; appeals against permanent bans are decided by an admin. We
        can uphold, shorten or overturn the decision, and we&apos;ll email you the outcome.
      </p>
      <p>
        Appeals are separate from reports. To report a page, link or message, use the{" "}
        <strong>Report</strong> button on it, or our <Link href="/contact">report form</Link>.
      </p>

      <h2 id="staff">Our staff team</h2>
      <p>
        Reports are handled by Refract&apos;s support staff, moderators and admins. Every decision
        is logged, can be reviewed by another team member, and is reversed if it was wrong.
      </p>
    </LegalPage>
  );
}
