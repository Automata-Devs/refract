import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Cookie statement",
  description: "Refract only uses the cookies it needs to keep you signed in.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie statement"
      intro={
        <p>
          Refract only uses cookies that are needed for the site to work. There are no tracking,
          advertising or analytics cookies, so you won&apos;t see a cookie banner.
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
              <code>better-auth.state</code> and similar short-lived sign-in cookies
            </td>
            <td>Protect the sign-in flow when you use Google or Discord</td>
            <td>A few minutes</td>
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

      <h2>Other storage</h2>
      <p>
        While you wait for a verification email, your browser&apos;s session storage remembers the
        address so the &ldquo;resend&rdquo; button works. It&apos;s cleared when you close the tab.
      </p>
      <p>
        When a page is marked as sensitive and you confirm you&apos;re 18 or older, session storage
        remembers that for that page, so you aren&apos;t asked again on every visit. It&apos;s also
        cleared when you close the tab.
      </p>

      <h2>Analytics without cookies</h2>
      <p>
        Page statistics are counted without cookies or any storage on your device. Our{" "}
        <Link href="/privacy">privacy policy</Link> explains how.
      </p>

      <h2>Embedded players</h2>
      <p>
        A page can include a player from YouTube, Spotify, SoundCloud, Twitch, TikTok or Apple
        Music. It stays a placeholder until you press play. Only then does your browser connect to
        that service, which may set its own cookies under its own policy.
      </p>
    </LegalPage>
  );
}
