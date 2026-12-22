import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/cookie-consent";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Cookie statement",
  description:
    "Refract only sets the cookies it needs to keep you signed in. Embedded players load only with your OK.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie statement"
      intro={
        <p>
          Refract only sets cookies that are needed for the site to work. There are no tracking,
          advertising or analytics cookies. The one thing we ask you about is whether embedded
          players from other services may load straight away, because those services can set their
          own cookies.
        </p>
      }
    >
      <h2>Cookies we set</h2>
      <table
        style={
          { "--c1": '"Name"', "--c2": '"Purpose"', "--c3": '"Duration"' } as React.CSSProperties
        }
      >
        <thead>
          <tr>
            <th>Name</th>
            <th>Purpose</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>better-auth.session_token</code> (with a <code>__Secure-</code> prefix on our
              live site)
            </td>
            <td>Keeps you signed in. Only set when you sign in.</td>
            <td>Up to 30 days, or until you sign out</td>
          </tr>
          <tr>
            <td>
              <code>refract_invite</code>
            </td>
            <td>
              Remembers the closed-beta invite you opened while you create your account. Only set
              when you use an invite.
            </td>
            <td>Up to 7 days</td>
          </tr>
          <tr>
            <td>
              <code>rf_unlock_…</code>
            </td>
            <td>
              Remembers that you typed the right password for a password-locked page, so you
              don&apos;t have to type it again. Only set when you unlock a page.
            </td>
            <td>7 days, or until the owner changes the password</td>
          </tr>
          <tr>
            <td>
              <code>better-auth.state</code> and similar short-lived sign-in cookies
            </td>
            <td>Protect the sign-in flow when you use Google or Discord</td>
            <td>A few minutes</td>
          </tr>
          <tr>
            <td>
              <code>better-auth.trust_device</code>
            </td>
            <td>
              Skips the two-step code on this device. Only set when you tick “Don&apos;t ask again
              on this device”.
            </td>
            <td>Up to 30 days</td>
          </tr>
          <tr>
            <td>
              <code>refract_page</code>
            </td>
            <td>
              Remembers which of your pages the dashboard shows, if you have more than one. Only set
              when you create or switch pages.
            </td>
            <td>One year, or until you switch again</td>
          </tr>
        </tbody>
      </table>
      <p>
        These are strictly necessary, so the law doesn&apos;t require consent for them. Visitors who
        don&apos;t sign in get no cookies from us at all.
      </p>

      <h2>Your cookie choice</h2>
      <p>
        On your first visit we ask whether embedded players may load straight away. Reject all,
        Accept all and your own choice are all one tap away, and nothing optional loads before you
        choose. We keep your answer in your browser&apos;s local storage as{" "}
        <code>refract-consent</code>, so it isn&apos;t sent to us, and ask again after a year. You
        can change it at any time with &ldquo;Cookie settings&rdquo; at the bottom of every page, or
        under Settings in your dashboard.
      </p>
      <p>
        <CookieSettingsButton className="underline underline-offset-2" />
      </p>
      <h2>Other storage</h2>
      <p>
        While you wait for a verification code, your browser&apos;s session storage remembers the
        address so the &ldquo;resend&rdquo; button works. It&apos;s cleared when you close the tab.
      </p>
      <p>
        When a page is marked as sensitive and you confirm you&apos;re 18 or older, session storage
        remembers that for that page, so you aren&apos;t asked again on every visit. It&apos;s also
        cleared when you close the tab.
      </p>

      <p>
        If you close the Discord banner or answer the &ldquo;Join our Discord&rdquo; prompt in the
        dashboard, local storage remembers that as <code>refract-discord-banner</code> and{" "}
        <code>refract-discord-prompt</code>, so you aren&apos;t asked on every visit.
      </p>
      <p>
        The waitlist and sign-up forms load Cloudflare Turnstile, which checks that you&apos;re not
        a bot. So do password resets, new verification codes and contact messages sent without
        logging in, and logins or password-protected pages after several wrong passwords. It keeps
        fake accounts, spam and password guessing out, isn&apos;t used for advertising and only
        loads when one of these needs it.
      </p>

      <h2>Analytics without cookies</h2>
      <p>
        Page statistics are counted without cookies or any storage on your device. Our{" "}
        <Link href="/privacy">privacy policy</Link> explains how.
      </p>

      <h2>Embedded players (optional)</h2>
      <p>
        A page can include a player from YouTube, Spotify, SoundCloud, Twitch, TikTok or Apple
        Music. Unless you have allowed embedded players, it stays a placeholder until you press
        play. Only then does your browser connect to that service, which sees your IP address and
        may set its own cookies under its own policy. If you allow embedded players, they load as
        soon as you open a page that has one. You can withdraw that at any time in the cookie
        settings.
      </p>
    </LegalPage>
  );
}
