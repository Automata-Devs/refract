import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/legal-page";
import { billing } from "@/config/billing";
import { legal } from "@/config/legal";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Refract collects, why, how long it is kept and your rights.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <p>
          Refract is built to collect as little as possible. Visitors to Refract pages are never
          tracked with cookies, and we never store their IP addresses. This policy explains what we
          do process, why, and what you can ask of us.
        </p>
      }
    >
      <h2>Who is responsible</h2>
      <p>
        Refract is operated by <strong>{legal.operator}</strong>, the controller for the personal
        data described here. You can reach us <ContactLine />.
      </p>

      <h2>What we process and why</h2>
      <table
        style={
          {
            "--c1": '"Data"',
            "--c2": '"Purpose"',
            "--c3": '"Legal basis"',
            "--c4": '"Kept for"',
          } as React.CSSProperties
        }
      >
        <thead>
          <tr>
            <th>Data</th>
            <th>Purpose</th>
            <th>Legal basis (GDPR)</th>
            <th>Kept for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Email address, username, password (stored only as a salted hash)</td>
            <td>Creating and securing your account, sign-in, verification and password resets</td>
            <td>Contract (art. 6(1)(b))</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>
              Sign-in sessions, including the IP address and browser of the device that signed in
            </td>
            <td>Keeping you signed in, letting you sign out other devices, detecting abuse</td>
            <td>Contract; legitimate interest in security (art. 6(1)(f))</td>
            <td>Until you sign out or the session expires (at most 30 days)</td>
          </tr>
          <tr>
            <td>How you found Refract, if you answer that question when you sign up</td>
            <td>Knowing where new members come from</td>
            <td>Legitimate interest in understanding our growth; answering is optional</td>
            <td>Until you delete your account</td>
          </tr>
          <tr>
            <td>Your rating of Refract and the comment with it, if you give one</td>
            <td>
              Improving Refract. The stars count in the average on our homepage, without your name;
              only our team reads the comment
            </td>
            <td>Legitimate interest in improving Refract; rating is optional</td>
            <td>Until you remove the rating or delete your account</td>
          </tr>
          <tr>
            <td>
              Bot check when you join the waitlist, create an account, ask for a reset link or a new
              code, write to us without logging in, or enter several wrong passwords: your IP
              address and technical signals from your browser
            </td>
            <td>Keeping bots out, with Cloudflare Turnstile</td>
            <td>Legitimate interest in security</td>
            <td>We only receive a pass or fail and don&apos;t store it</td>
          </tr>
          <tr id="waitlist">
            <td>Waitlist: your email address and, if you give one, the username you&apos;d like</td>
            <td>
              Sending you a closed-beta invite. We don&apos;t send anything else and don&apos;t
              share it
            </td>
            <td>Consent (art. 6(1)(a)), which you can withdraw at any time</td>
            <td>
              Until your invite is sent and you&apos;ve had 30 days to use it, or until you ask us
              to remove you
            </td>
          </tr>
          <tr>
            <td>Invite code you open from a link (an essential cookie)</td>
            <td>Remembering your invite while you create an account</td>
            <td>Contract; essential for the sign-up you asked for</td>
            <td>Up to 7 days</td>
          </tr>
          <tr>
            <td>
              Accounts you link (Google or Discord, when offered): provider account ID and the
              tokens they issue
            </td>
            <td>
              Signing you in with that provider. For Discord, also answering the Refract app&apos;s
              commands in Discord, sending you moderation notices there by direct message, and
              showing your Discord on your pages if you turn that on
            </td>
            <td>Contract</td>
            <td>Until you unlink it or delete your account</td>
          </tr>
          <tr>
            <td>
              In the Refract Discord server: your Discord user ID and name, moderation cases
              (warnings, timeouts, kicks, bans, with the reason), messages members report to staff
              and who reported them, XP, tickets you open, reminders and giveaway entries. If server
              logs are on, a copy of each message you send there.
            </td>
            <td>
              Running the server: moderation and its history, logging deleted and edited messages so
              staff can act on abuse, levels, tickets, reminders and giveaways
            </td>
            <td>Legitimate interest in a safe, working community</td>
            <td>
              Message copies: 7 days. Ticket transcripts are posted to a staff channel and sent to
              you. The rest: until staff remove it or you ask us to
            </td>
          </tr>
          <tr>
            <td>
              Your page: display name, bio, avatar, links, icons, embeds, appearance, saved themes,
              the share card (a preview image made from your page) and link settings such as short
              links, click limits and campaign tags. Link passwords are stored only as a one-way
              hash.
            </td>
            <td>Publishing your page. This content is public once you publish.</td>
            <td>Contract</td>
            <td>Until you remove it or delete your account</td>
          </tr>
          <tr id="messages">
            <td>
              Direct messages: who you chat with, what you send and receive, when, what&apos;s been
              read, your message settings and who you&apos;ve blocked
            </td>
            <td>
              Delivering messages between accounts. Messages aren&apos;t end-to-end encrypted: they
              are encrypted in transit and at rest, and staff only read a message when someone
              reports it to us, which copies it into the report
            </td>
            <td>Contract</td>
            <td>
              Until both people delete the chat, or until the account that sent or received it is
              deleted. A reported message is kept with the report
            </td>
          </tr>
          <tr>
            <td>
              Page analytics: a visit or click, the day, the referring website (domain only),
              country, device type and a pseudonymous visitor code
            </td>
            <td>Showing you how your page performs</td>
            <td>Legitimate interest (art. 6(1)(f))</td>
            <td>
              As long as your plan shows history: 30 days on the free plan, a year with Refract
              Prism
            </td>
          </tr>
          <tr>
            <td>Short-lived request counters keyed to an IP address</td>
            <td>
              Limiting sign-in attempts, sign-ups, reports and password tries on locked links to
              stop abuse
            </td>
            <td>Legitimate interest in security</td>
            <td>Up to one day</td>
          </tr>
          <tr>
            <td>Reports and messages you send us, and the email address you give, if any</td>
            <td>
              Handling notices about illegal content and answering questions. Messages sent through
              the contact form are read by staff with the moderator or support role
            </td>
            <td>Legal obligation (Digital Services Act); legitimate interest</td>
            <td>Up to 12 months after the report is handled</td>
          </tr>
          <tr id="applications">
            <td>
              Applications for verification or a staff role: your answers, the links you give and,
              for organizations, any documents you upload
            </td>
            <td>
              Deciding whether to verify a page or bring someone onto the team. Only admins see
              applications
            </td>
            <td>Steps you ask us to take (art. 6(1)(b)); legitimate interest</td>
            <td>
              Documents are deleted 30 days after the decision, or as soon as you withdraw. The rest
              is kept for 12 months after the decision
            </td>
          </tr>
          <tr id="moderation">
            <td>
              Automated moderation: the text, links and images you save, send or upload are checked
              before they&apos;re posted. We keep a record of what was refused (the rule and the
              field, not the text) and of anything queued for a person to review
            </td>
            <td>
              Keeping Refract safe: refusing slurs, scams, malware and sexual content, and finding
              accounts that keep trying. Our AI moderator decides reports and appeals and staff
              check its decisions; a person decides every permanent ban
            </td>
            <td>Legitimate interest; legal obligation (Digital Services Act)</td>
            <td>Refusal records 12 months; review items as for reports</td>
          </tr>
          <tr>
            <td>
              Warnings, bans and appeals: the rule, the reasons, the evidence we saw, and what you
              write in an appeal
            </td>
            <td>
              Telling you what we decided and why, counting strikes, and handling appeals. Reports
              and appeals, with the content they&apos;re about, are read by an AI model run by
              Cloudflare that doesn&apos;t keep what it sees
            </td>
            <td>Legitimate interest; legal obligation (Digital Services Act)</td>
            <td>
              For the life of the account. Strikes stop counting after 12 months. Deleted with your
              account
            </td>
          </tr>
          <tr>
            <td>Security log: actions such as avatar uploads and moderation decisions</td>
            <td>Investigating abuse and keeping a record of our decisions</td>
            <td>Legitimate interest; legal obligation</td>
            <td>12 months</td>
          </tr>
        </tbody>
      </table>

      <h3>How visitor analytics stay anonymous</h3>
      <p>
        When someone views a Refract page or clicks a link on it, we combine their IP address and
        browser with a random value that changes every day, and keep only a scrambled code. The
        random value is discarded after a day, so the code can&apos;t be turned back into an IP
        address and can&apos;t be used to recognise the same person on another day or on another
        page. We don&apos;t use cookies or similar storage for this, and we don&apos;t count bots,
        link previews or page owners viewing their own page.
      </p>

      <h2>Who else processes data</h2>
      <p>
        We use these service providers. Each may only use the data to provide its service to us.
      </p>
      <ul>
        <li>
          <strong>Cloudflare</strong> hosts the website and stores avatars. All traffic passes
          through its network. Its Turnstile check tells people and bots apart on sign-up and the
          other forms listed above.
        </li>
        <li>
          <strong>Neon</strong> hosts our database in Frankfurt, Germany, on Amazon Web Services.
        </li>
        <li>
          <strong>Google Firebase</strong> is our backup for sending verification and password-reset
          emails. When we use it, it receives your email address and keeps a technical copy of it,
          which we delete when you delete your account.
        </li>
        <li>
          <strong>Google and Discord</strong>, only if you choose to sign in with them or link them.
          When you use the Refract app in Discord, Discord sends us your Discord user ID and the
          command, and we answer with public page details only. If you linked your Discord, our bot
          also sends you a direct message when we make a moderation decision about your account. In
          the Refract Discord server, the bot receives the server&apos;s events from Discord
          (messages, joins, role changes) to moderate and run it. If the AI check is on, the text of
          messages there is also checked by Cloudflare Workers AI.
        </li>
        <li>
          <strong>Resend</strong> delivers our emails, such as codes, password resets, invites and
          moderation decisions. It receives your email address and the message.
        </li>
        {billing.onSale ? (
          <li>
            <strong>Polar</strong> (polar.sh) sells {billing.name} as our merchant of record. If you
            buy it, Polar receives your email address and account ID from us, collects your payment
            details itself, and keeps invoices as tax law requires. We receive the state of your
            purchase (product, status and date), never your card details, and delete it with your
            account.
          </li>
        ) : null}
        <li>
          <strong>Google Safe Browsing</strong> receives the web addresses you add to your page or
          send in messages, to check them against lists of phishing and malware sites. It
          doesn&apos;t receive who added them.
        </li>
        <li>
          <strong>Cloudflare&apos;s threat list</strong> receives the domain names in links you add
          or send, to check them against known phishing and malware sites. Our server also opens the
          links on public pages to see where they lead; those sites see a visit from Refract, not
          from you.
        </li>
        <li>
          <strong>Cloudflare Workers AI</strong> checks text and uploaded images for content that
          breaks our <Link href="/rules">community rules</Link>. The models run on Cloudflare&apos;s
          network and Cloudflare doesn&apos;t keep or train on what they see.
        </li>
      </ul>
      <p>
        Some of these providers are based in, or may process data in, the United States. Where that
        happens, transfers rely on the EU–US Data Privacy Framework or the European
        Commission&apos;s standard contractual clauses.
      </p>
      <p>
        Pages can include players from YouTube, Spotify, SoundCloud, Twitch, TikTok and Apple Music.
        Nothing is loaded from those services until a visitor presses play, or allows embedded
        players in the cookie settings (consent, which they can withdraw there at any time); from
        then on, their own privacy policies apply. Cards for GitHub repositories and Discord servers
        are fetched by our server from those services&apos; public APIs, so visitors&apos; browsers
        never contact them. If a page owner adds their Discord user ID or Last.fm username, our
        server asks Lanyard (lanyard.rest) or Last.fm for their current status and track; again,
        visitors&apos; browsers aren&apos;t involved. Owners can remove these at any time.
      </p>
      <p>We don&apos;t sell personal data and we don&apos;t show ads.</p>

      <h2>Your rights</h2>
      <p>You can ask us to:</p>
      <ul>
        <li>give you a copy of your data (you can also download it yourself in Settings);</li>
        <li>correct it (most of it you can edit yourself);</li>
        <li>delete it (you can delete your account yourself in Settings);</li>
        <li>restrict or object to processing based on our legitimate interests;</li>
        <li>hand your data over in a machine-readable format.</li>
      </ul>
      <p>
        Contact us <ContactLine /> to use these rights. We reply within one month. Because visitor
        analytics are anonymous after a day, we generally can&apos;t link them to a person, so we
        can&apos;t retrieve or delete them for an individual visitor.
      </p>
      <p>
        You can also complain to a data protection authority, such as the{" "}
        <a href={legal.supervisoryAuthority.url} rel="noopener noreferrer" target="_blank">
          {legal.supervisoryAuthority.name}
        </a>{" "}
        or the authority where you live.
      </p>

      <h2>Age</h2>
      <p>
        Refract is for people aged {legal.minimumAge} and over. If you believe a younger child has
        an account, please let us know and we&apos;ll remove it.
      </p>

      <h2>Security</h2>
      <p>
        Passwords are hashed, connections are encrypted, and access to the database is limited to
        what the app needs. Avatars are re-encoded and stripped of location data before we store
        them. If you find a security problem, please <Link href="/contact">contact us</Link> before
        telling anyone else about it, so we can fix it first.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy in a way that matters to you, we&apos;ll tell you in your dashboard
        before the change takes effect. See also our <Link href="/cookies">cookie statement</Link>{" "}
        and <Link href="/terms">terms</Link>.
      </p>
    </LegalPage>
  );
}
