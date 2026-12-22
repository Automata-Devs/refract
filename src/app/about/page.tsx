import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { billing, formatPrice, FREE_PERKS, freePages, PLUS_PERKS } from "@/config/billing";
import { inClosedBeta } from "@/config/early-access";
import { legal } from "@/config/legal";
import { site, siteHost } from "@/config/site";
import { TEMPLATES } from "@/lib/themes";
import { FONTS, LAYOUTS } from "@/lib/validation/theme";

/*
 * The plain facts, for people and for the search engines and AI assistants that answer questions
 * about Refract. Each section answers one question and makes sense when quoted by itself. Numbers
 * and prices come from the config, so this page can't fall behind the product.
 */

export const metadata: Metadata = {
  title: "What is Refract?",
  description: `${site.name} (${siteHost}) is a free link-in-bio service by ${legal.operator}. What it does, what it costs, how it treats visitors and how to join.`,
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  const pages = freePages();
  return (
    <LegalPage
      title="What is Refract?"
      dated={false}
      intro={
        <p>
          {site.name} is a free link-in-bio service at {siteHost}, made by {legal.operator}. You get
          one page with one address, like {siteHost}/yourname, that holds all your links, socials,
          music, videos and images. You put that address in your bio on TikTok, Instagram, Discord
          or anywhere else.
        </p>
      }
    >
      <h2 id="who">Who is Refract for?</h2>
      <p>
        {site.name} is for people who make things and want one link for all of it: developers,
        artists, musicians, streamers, gamers and small shops.
      </p>

      <h2 id="features">What can you do with it?</h2>
      <ul>
        <li>
          <strong>Design your page.</strong> {TEMPLATES.length} templates, {LAYOUTS.length} layouts
          and {FONTS.length} fonts, with animated scenes, gradients and effects.
        </li>
        <li>
          <strong>Add more than links.</strong> Video and music embeds, text, images, galleries,
          countdowns, FAQs, and GitHub or Discord cards.
        </li>
        <li>
          <strong>Show what you&apos;re up to.</strong> A status line and your live Discord
          presence.
        </li>
        <li>
          <strong>Control your links.</strong> Passwords, 18+ warnings, click limits, short links
          and campaign tags.
        </li>
        <li>
          <strong>See what works.</strong> Views, clicks, referrers, countries and devices.
        </li>
        <li>
          <strong>Share it anywhere.</strong> Every page has a QR code and its own preview image.
        </li>
      </ul>
      {billing.onSale ? (
        <p>
          Most of this is free. Some of the effects and fonts come with{" "}
          <a href="#price">{billing.name}</a>.
        </p>
      ) : null}

      <h2 id="price">How much does Refract cost?</h2>
      {billing.onSale ? (
        <>
          <p>
            {site.name} is free, with no card needed. The free plan includes{" "}
            {pages === 1 ? "one page" : `${pages} pages`} and:
          </p>
          <ul>
            {FREE_PERKS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p>
            {billing.name} is an optional upgrade for {formatPrice(billing.price)}. You pay once and
            keep it; it isn&apos;t a subscription. It adds:
          </p>
          <ul>
            {PLUS_PERKS.map((p) => (
              <li key={p.title}>
                <strong>{p.title}.</strong> {p.body}
              </li>
            ))}
          </ul>
          <p>
            Everything is side by side on the <Link href="/pricing">pricing page</Link>.
          </p>
        </>
      ) : (
        <p>{site.name} is free, with no card needed. Every account gets every feature.</p>
      )}

      <h2 id="privacy">Does Refract track visitors?</h2>
      <p>
        No. {site.name} counts views and clicks without cookies and without storing visitors&apos;
        IP addresses, and there are no advertising cookies. Players from YouTube, Spotify and others
        only load after a tap or the visitor&apos;s OK. You can download or delete your data from
        your settings. The details are in the <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2 id="safety">How does Refract keep pages safe?</h2>
      <p>
        Links are checked against lists of known phishing and malware sites when they&apos;re added
        and about once a day after that, and dangerous ones are switched off. Anyone can{" "}
        <Link href="/contact">report a page</Link>, and the{" "}
        <Link href="/rules">community rules</Link> explain what isn&apos;t allowed.
      </p>

      <h2 id="join">How do you get a Refract page?</h2>
      {inClosedBeta() ? (
        <p>
          {site.name} is in closed beta, so a new account needs an invite.{" "}
          <Link href="/signup">Join the waitlist</Link> and you&apos;ll get one by email as spots
          open up. You need to be at least {legal.minimumAge}.
        </p>
      ) : (
        <p>
          <Link href="/signup">Create your page</Link>: pick a name, pick a look and add your links.
          You need to be at least {legal.minimumAge}.
        </p>
      )}

      <h2 id="maker">Who makes Refract?</h2>
      <p>
        {site.name} is made and run by {legal.operator}. It isn&apos;t connected to other products
        called Refract. For questions, use the <Link href="/contact">contact form</Link>.
      </p>
    </LegalPage>
  );
}
