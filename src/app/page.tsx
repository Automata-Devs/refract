import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Breakdown } from "@/app/dashboard/analytics/breakdown";
import { TrafficChart } from "@/app/dashboard/analytics/traffic-chart";
import type { ProfileViewData } from "@/components/profile/types";
import { Scene } from "@/components/scene";
import { ClaimForm } from "@/components/site/claim-form";
import { BlocksDemo, type BlockNote } from "@/components/site/home/blocks-demo";
import { Refracted } from "@/components/site/home/refracted";
import { TryIt } from "@/components/site/home/try-it";
import { SiteFooter } from "@/components/site/site-footer";
import { PrismDemo } from "@/components/site/prism-demo";
import { REVIEWS } from "@/config/reviews";
import { SignedIn } from "@/components/site/signed-in";
import { SiteHeader } from "@/components/site/site-header";
import { SiteJsonLd } from "@/components/site/site-json-ld";
import { billing, formatPrice, FREE_PERKS, freePages, PLUS_PERKS } from "@/config/billing";
import { earlyAccess, inClosedBeta, inEarlyAccess } from "@/config/early-access";
import { limit } from "@/config/plans";
import { look, SHOWCASE } from "@/config/showcase";
import { site, siteHost } from "@/config/site";
import { PLATFORM_COUNT } from "@/lib/platforms";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FREE_PAGES = freePages();
const PLUS_PAGES = limit("plus", "profiles");

/** The showcase's illustrator, with one of every kind of block worth pointing at. */
const june = SHOWCASE.find((s) => s.id === "art")!.data;
const DEMO: ProfileViewData = {
  ...june,
  theme: look("sunprint"),
  extras: june.extras && { ...june.extras, status: { emoji: "", text: "Printing in the studio" } },
  blocks: [
    ...june.blocks.filter((b) => b.type === "social"),
    {
      id: "links",
      type: "link",
      title: "Print shop",
      url: "https://example.com/prints",
      featured: false,
      data: { note: "Risographs from €18", image: "/samples/print.webp" },
    },
    {
      id: "countdown",
      type: "countdown",
      title: "Summer print drop",
      url: null,
      featured: false,
      data: { at: `${new Date().getUTCFullYear() + 1}-06-01T17:00:00Z`, doneText: "Out now" },
    },
    {
      id: "embed",
      type: "embed",
      title: "How I mix colours",
      url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
      featured: false,
    },
    {
      id: "text",
      type: "text",
      title: "About the prints",
      url: null,
      featured: false,
      data: {
        body: "Two or three inks, soy based, on paper that shows it. Every run is numbered.",
      },
    },
    {
      id: "faq",
      type: "faq",
      title: "Before you ask",
      url: null,
      featured: false,
      data: {
        items: [
          { q: "Do you ship abroad?", a: "Yes, flat and tracked." },
          { q: "Can I order a portrait?", a: "Yes, the list opens every month." },
        ],
      },
    },
  ],
};

const BLOCKS: BlockNote[] = [
  {
    id: "links",
    title: "Links with a face",
    text: `A picture, a note, your own icon, or a tile twice the size. ${PLATFORM_COUNT} platforms get their logo by themselves. Links can also hide behind a password, open on a date or stop after so many clicks.`,
  },
  {
    id: "countdown",
    title: "Countdowns",
    text: "To a release, a stream or a show. When it reaches zero, it says what you want it to say.",
  },
  {
    id: "embed",
    title: "Video and music",
    text: "YouTube, Spotify, SoundCloud, Twitch, TikTok and Apple Music. Players wait for a tap, so your page stays quick and nobody is tracked by accident.",
  },
  {
    id: "text",
    title: "Your own words",
    text: "Text, pictures, galleries, section titles, and cards for a GitHub project or a Discord server.",
  },
  {
    id: "faq",
    title: "Answers",
    text: "The questions people keep sending you, folded away until someone needs one.",
  },
  {
    id: "status",
    title: "What you're up to",
    text: "A status line, and if you link Discord, whether you're online and what you're playing.",
  },
];

/** Made up, and said so next to the chart. Four weeks with a release in the last one. */
const EXAMPLE_VIEWS = [
  31, 28, 35, 40, 52, 61, 44, 33, 36, 41, 38, 57, 66, 49, 37, 42, 45, 51, 63, 72, 58, 46, 88, 164,
  131, 107, 96, 84,
];
const EXAMPLE_SERIES = EXAMPLE_VIEWS.map((views, i) => ({
  day: `2026-10-${String(i + 1).padStart(2, "0")}`,
  views,
  clicks: Math.round(views * (0.38 + (i % 5) * 0.03)),
}));

const TRUST: [string, string][] = [
  ["No tracking cookies", "Visits are counted without cookies and without keeping IP addresses."],
  ["Players ask first", "YouTube, Spotify and the rest load after a tap or the visitor's OK."],
  [
    "Links are checked",
    "Links are scanned before people open them, and our moderators look at every report.",
  ],
  ["Your data stays yours", "Download everything or delete your account from your settings."],
];

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "What is Refract?",
    a: (
      <>
        {site.name} is a free link-in-bio service: one page, at one address, for all your links,
        socials, music, videos and images. Put it in your bio and people find everything you make.{" "}
        <Link href="/about" className="underline underline-offset-2 hover:text-ink-100">
          More about {site.name}
        </Link>
        .
      </>
    ),
  },
  ...(inEarlyAccess()
    ? [
        {
          q: inClosedBeta() ? "How do I get in?" : "What does early access mean?",
          a: (
            <>
              {inClosedBeta() ? (
                <>
                  Refract is in closed beta, so new accounts need an invite. Join the waitlist and
                  we&apos;ll email you one as spots open up
                  {earlyAccess.discordInvite ? (
                    <>
                      , or join our{" "}
                      <a
                        href={earlyAccess.discordInvite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2 hover:text-ink-100"
                      >
                        Discord server
                      </a>
                      , where invites go out first
                    </>
                  ) : null}
                  . Expect the odd rough edge while we finish it.
                </>
              ) : (
                <>
                  Refract is new and still changing. Everything works, but expect the odd rough edge
                  while we finish it.
                </>
              )}{" "}
              Everyone who joins during early access keeps the{" "}
              <Link href="/badges" className="underline underline-offset-2 hover:text-ink-100">
                Early supporter badge
              </Link>{" "}
              for good, and feedback goes straight to the people building it.
            </>
          ),
        },
      ]
    : []),
  {
    q: "Is Refract free?",
    a: billing.onSale ? (
      <>
        Yes. Your page, every block, analytics and messages are free, with no card needed.{" "}
        {billing.name} ({formatPrice(billing.price)} once) adds video backgrounds, your own cursor,
        every effect and font, and up to {PLUS_PAGES} pages.{" "}
        <Link href="/pricing" className="underline underline-offset-2 hover:text-ink-100">
          See pricing
        </Link>
        .
      </>
    ) : (
      `Yes. Everything on this page is free right now, including up to ${FREE_PAGES} pages per account. No card needed to start.`
    ),
  },
  {
    q: "Who is it for?",
    a: "Anyone who makes things and wants one link for all of it: developers, artists, musicians, streamers, gamers, small shops.",
  },
  {
    q: "Do my visitors get tracked?",
    a: (
      <>
        No. Analytics are counted without cookies and without storing IP addresses, and third-party
        players wait for a tap or the visitor&apos;s OK. The details are in our{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-ink-100">
          privacy policy
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I change the look later?",
    a: "Any time. Switch templates, layouts, fonts or backgrounds; the preview shows the change before visitors do.",
  },
  {
    q: "What happens to my data if I leave?",
    a: "You can download a copy of it and delete your account from Settings. Deleting removes your pages, links, uploads and analytics.",
  },
];

const link = "underline decoration-white/30 underline-offset-4 hover:decoration-current";
const wide = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";
const heading = "font-display text-5xl leading-[0.98] tracking-tight text-balance sm:text-6xl";

export default function Home() {
  return (
    <>
      <SiteJsonLd />
      <Scene />
      <SiteHeader />

      <main id="main" className="flex-1 overflow-x-clip">
        <section
          aria-labelledby="hero"
          className="grid grid-cols-[minmax(0,1fr)] gap-y-10 pt-10 lg:h-[clamp(40rem,calc(100dvh-7rem),54rem)] lg:grid-cols-[minmax(0,41fr)_minmax(0,59fr)] lg:pt-6 lg:pb-4"
        >
          <div className="flex flex-col justify-center px-5 sm:px-8 lg:pr-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
            <h1
              id="hero"
              className="font-display text-[clamp(3.25rem,1.6rem+4.6vw,6rem)] leading-[0.92] tracking-[-0.02em] text-balance"
            >
              The link in your bio should look like you
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-pretty text-ink-200">
              Refract puts your links, music, videos and work on one page, and gives that page a
              look of its own. One address, and nothing about it looks borrowed.
            </p>
            <div className="mt-8">
              <ClaimForm id="claim" />
              <p className="mt-3 text-sm text-ink-300">
                {inClosedBeta()
                  ? "Refract is in closed beta. Pick a name to join the waitlist."
                  : inEarlyAccess()
                    ? "Free during early access. No card needed."
                    : "Free to start. No card needed."}
              </p>
              {REVIEWS.onHomepage ? (
                <a
                  href={REVIEWS.readUrl}
                  target="_blank"
                  rel="noopener"
                  className="mt-3 inline-block rounded text-sm text-ink-200 underline decoration-white/30 underline-offset-4 hover:decoration-current"
                >
                  Read our reviews on Trustpilot
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null}
            </div>
          </div>
          <Refracted />
        </section>

        <section id="try" className={`${wide} scroll-mt-24 pt-28 pb-28 sm:pt-36 lg:pb-32`}>
          <TryIt host={siteHost} cta={inClosedBeta() ? "Ask for" : "Claim"} />
        </section>

        <section
          id="features"
          aria-labelledby="blocks-heading"
          className="scroll-mt-14 bg-paper py-20 text-ink-950 sm:py-28"
        >
          <div className={wide}>
            <h2 id="blocks-heading" className={`${heading} max-w-3xl`}>
              Put more on it than a list of links
            </h2>
            <div className="mt-12">
              <BlocksDemo data={DEMO} notes={BLOCKS} />
            </div>
            <p className="mt-12 max-w-2xl text-pretty text-ink-950/75">
              Every page also comes with a QR code to print, a picture for when it&apos;s shared,
              short links, and messages from other members if you want them. Moving over? Paste your
              Linktree address and pick what to bring.
            </p>
          </div>
        </section>

        <section id="privacy" className={`${wide} scroll-mt-24 pt-28 sm:pt-36`}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-20">
            <div>
              <h2 className={heading}>You see what works. Nobody gets followed.</h2>
              <dl className="mt-9 grid gap-5">
                {TRUST.map(([title, text]) => (
                  <div key={title}>
                    <dt className="font-medium">{title}</dt>
                    <dd className="mt-0.5 max-w-md text-ink-300">{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-6 text-sm text-ink-300">
                The details are in the{" "}
                <Link href="/privacy" className={link}>
                  privacy policy
                </Link>
                .
              </p>
            </div>
            <figure className="min-w-0 lg:pt-3">
              <TrafficChart series={EXAMPLE_SERIES} />
              <div className="mt-9 grid gap-x-10 gap-y-8 sm:grid-cols-2">
                <Breakdown
                  title="Most opened links"
                  unit="Clicks"
                  empty=""
                  rows={[
                    { key: "a", label: "Slow Weather", n: 412 },
                    { key: "b", label: "Tour dates", n: 167 },
                    { key: "c", label: "Vinyl and shirts", n: 74 },
                  ]}
                />
                <Breakdown
                  title="Where people came from"
                  unit="Views"
                  empty=""
                  rows={[
                    { key: "a", label: "instagram.com", n: 803 },
                    { key: "b", label: "youtube.com", n: 416 },
                    { key: "c", label: "QR code", n: 138 },
                  ]}
                />
              </div>
              <figcaption className="mt-6 text-sm text-ink-300">
                The analytics from your dashboard, with example numbers.
              </figcaption>
            </figure>
          </div>
        </section>

        {billing.onSale ? (
          <section
            id="pricing"
            aria-labelledby="pricing-heading"
            className={`${wide} scroll-mt-24 pt-28 sm:pt-36`}
          >
            <h2 id="pricing-heading" className={`${heading} max-w-3xl`}>
              Free, or {formatPrice(billing.price)} once
            </h2>
            <div className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_21rem]">
              <Plan
                name="Free"
                text="A finished page, not a trial."
                perks={["One page", ...FREE_PERKS]}
              />
              <Plan
                name={billing.name}
                text="Pay once and keep it. There is no subscription."
                perks={PLUS_PERKS.slice(0, 6).map((p) => `${p.title}. ${p.body}`)}
              />
              <div className="max-md:order-first md:max-lg:col-span-2">
                <PrismDemo name={billing.name} />
              </div>
            </div>
            <p className="mt-8 text-ink-300">
              <Link href="/pricing" className={link}>
                See everything side by side
              </Link>
            </p>
          </section>
        ) : null}

        <section
          id="faq"
          aria-labelledby="faq-heading"
          className={`${wide} grid scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-10 pt-28 sm:pt-36 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-20`}
        >
          <div>
            <h2 id="faq-heading" className={heading}>
              Good to know
            </h2>
            <p className="mt-4 text-ink-300">
              Something else?{" "}
              <Link href="/contact" className={link}>
                Ask us
              </Link>
              .
            </p>
          </div>
          <div className="border-t border-white/12">
            {FAQ.map((f) => (
              <details
                key={f.q}
                className="group border-b border-white/12 [&_summary::-webkit-details-marker]:hidden"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-lg">
                  {f.q}
                  <Plus
                    className="size-5 shrink-0 text-ink-300 transition-transform group-open:rotate-45"
                    aria-hidden
                  />
                </summary>
                <p className="max-w-2xl pb-6 leading-relaxed text-ink-300">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="cta-heading" className={`${wide} py-32 sm:py-44`}>
          <h2
            id="cta-heading"
            className="max-w-4xl font-display text-6xl leading-[0.92] tracking-[-0.02em] text-balance sm:text-8xl"
          >
            Your name is probably still free
          </h2>
          <div className="mt-10">
            <ClaimForm id="claim-cta" label="Your address" />
            <p className="mt-4 text-sm text-ink-300">
              Already have a page?{" "}
              <SignedIn
                fallback={
                  <Link href="/login" className={link}>
                    Log in
                  </Link>
                }
              >
                <Link href="/dashboard" className={link}>
                  Dashboard
                </Link>
              </SignedIn>
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}

function Plan({ name, text, perks }: { name: string; text: string; perks: string[] }) {
  return (
    <div>
      <h3 className="text-xl font-medium">{name}</h3>
      <p className="mt-1 text-ink-300">{text}</p>
      <ul className="mt-5 divide-y divide-white/[0.09] border-y border-white/[0.09]">
        {perks.map((p) => (
          <li key={p} className="py-3 text-[0.9375rem] text-ink-200">
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}
