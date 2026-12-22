import {
  ArrowRight,
  ChartNoAxesColumn,
  Check,
  Layers,
  LayoutGrid,
  Lock,
  Palette,
  Plus,
  QrCode,
  Radio,
  ShieldCheck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LAYOUT_INFO, LayoutSketch } from "@/components/profile/layout-sketch";
import { PhoneFrame } from "@/components/profile/phone-frame";
import { Scene } from "@/components/scene";
import { earlyAccess, inClosedBeta, inEarlyAccess } from "@/config/early-access";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { SiteJsonLd } from "@/components/site/site-json-ld";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { SHOWCASE } from "@/config/showcase";
import { billing, formatPrice, freePages } from "@/config/billing";
import { limit } from "@/config/plans";
import { site, siteHost } from "@/config/site";
import { cn } from "@/lib/cn";
import { PLATFORM_COUNT } from "@/lib/platforms";
import { TEMPLATES } from "@/lib/themes";
import { FONTS, LAYOUTS } from "@/lib/validation/theme";
import { USERNAME_MAX } from "@/lib/validation/username-length";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FREE_PAGES = freePages();
const PLUS_PAGES = limit("plus", "profiles");

const FEATURES: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <Palette />,
    title: "Make it yours",
    text: `${TEMPLATES.length} templates, ${FONTS.length} fonts, scenes, gradients, image or video backgrounds and cursor effects.`,
  },
  {
    icon: <LayoutGrid />,
    title: "Every kind of block",
    text: "Links, headers, video and music embeds, text, images, galleries, countdowns, FAQs and GitHub or Discord cards.",
  },
  {
    icon: <Radio />,
    title: "Live status",
    text: "A status line, your Discord presence and what you're playing, updated while people look.",
  },
  {
    icon: <Lock />,
    title: "Creator tools",
    text: "Password and 18+ links, click limits, short links and campaign tags on any link.",
  },
  {
    icon: <ChartNoAxesColumn />,
    title: "Analytics, minus the tracking",
    text: "Views, clicks, referrers, countries and devices. No cookies, no stored IP addresses.",
  },
  {
    icon: <Layers />,
    title: "More than one page",
    text: billing.onSale
      ? `Up to ${PLUS_PAGES} pages with ${billing.name}: one for you, one for the band, one for the shop.`
      : `Up to ${FREE_PAGES} pages per account: one for you, one for the band, one for the shop.`,
  },
  {
    icon: <QrCode />,
    title: "QR codes and share cards",
    text: "Every page gets a printable QR code and its own preview image for chats and socials.",
  },
  {
    icon: <ShieldCheck />,
    title: "Checked links",
    text: "Outgoing links are checked, and anyone can report a page to a person who reads it.",
  },
];

const PRIVACY = [
  "No tracking or advertising cookies, ever",
  "Visitor IP addresses are never stored",
  "YouTube, Spotify and other players wait for a tap or the visitor's OK",
  "Download everything we hold, or delete it, from your settings",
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
        {billing.name} ({formatPrice(billing.price)} once) adds premium effects, every font, your
        own background, banner and music, up to {PLUS_PAGES} pages and no {site.name} badge.{" "}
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

function ClaimForm({ id, hero = false }: { id: string; hero?: boolean }) {
  return (
    <form action="/signup" method="get" className="w-full max-w-md">
      <Glass className="flex flex-wrap items-center gap-1 rounded-2xl p-1.5">
        {/* The address and name share a row; the button drops below them on narrow screens. */}
        <div className="flex min-w-[min(100%,15rem)] flex-1 items-center">
          {hero ? (
            <label htmlFor={id} className="pl-3 font-mono text-sm text-ink-300">
              {siteHost}/
            </label>
          ) : (
            <span aria-hidden className="pl-3 font-mono text-sm text-ink-300">
              {siteHost}/
            </span>
          )}
          <input
            id={id}
            name="username"
            placeholder="yourname"
            aria-label={hero ? undefined : "Your username"}
            autoComplete="username"
            spellCheck={false}
            maxLength={USERNAME_MAX}
            className="h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-ink-100 outline-none placeholder:text-ink-400"
          />
        </div>
        <button type="submit" className={buttonClass({ size: "md" }, "grow sm:grow-0")}>
          {inClosedBeta() ? "Join the waitlist" : hero ? "Get your link" : "Start free"}
        </button>
      </Glass>
    </form>
  );
}

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="font-mono text-[0.6875rem] tracking-[0.2em] text-(--accent) uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl">
        {title}
      </h2>
      {text ? <p className="mt-3 text-pretty text-ink-300">{text}</p> : null}
    </div>
  );
}

export default function Home() {
  const [left, center, right] = SHOWCASE;
  return (
    <>
      <SiteJsonLd />
      <Scene />
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto flex max-w-3xl flex-col items-center px-5 pt-16 text-center sm:pt-24">
          {inEarlyAccess() ? (
            <Link
              href="/badges"
              className="animate-rise rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[0.6875rem] tracking-[0.16em] text-ink-300 uppercase transition-colors hover:border-white/20 hover:text-ink-100"
            >
              {inClosedBeta()
                ? "Closed beta · join the waitlist"
                : "Early access · join now for the Early supporter badge"}
            </Link>
          ) : (
            <p className="animate-rise rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[0.6875rem] tracking-[0.16em] text-ink-300 uppercase">
              Link-in-bio for people who make things
            </p>
          )}
          <h1 className="mt-6 animate-rise font-display text-[clamp(2.75rem,8vw,5.5rem)] leading-[0.95] tracking-[-0.02em] text-balance [animation-delay:60ms]">
            Your corner of the internet, <em className="text-(--accent)">refracted.</em>
          </h1>
          <p className="mt-5 max-w-xl animate-rise text-lg leading-relaxed text-pretty text-ink-300 [animation-delay:120ms]">
            One page for your code, art, streams and drops, styled down to the cursor. Free, fast
            and without trackers.
          </p>
          <div className="mt-8 flex w-full animate-rise flex-col items-center gap-3 [animation-delay:180ms]">
            <ClaimForm id="claim" hero />
            <p className="text-sm text-ink-400">
              {inClosedBeta()
                ? "Closed beta: claim a name to join the waitlist. Free, no card needed."
                : inEarlyAccess()
                  ? "Free during early access. No card needed."
                  : "Free to start. No card needed."}
            </p>
          </div>
        </section>

        <section aria-label="Example pages" className="relative mt-14 px-5 sm:mt-20">
          <div className="mx-auto flex max-w-5xl items-end justify-center gap-6 lg:gap-10">
            <figure className="hidden -rotate-[4deg] md:block">
              <PhoneFrame data={left.data} scale={0.62} />
              <figcaption className="mt-3 text-center font-mono text-xs text-ink-400">
                {left.label}
              </figcaption>
            </figure>
            <figure className="relative z-10">
              <PhoneFrame data={center.data} scale={0.76} />
              <figcaption className="mt-3 text-center font-mono text-xs text-ink-400">
                {center.label}
              </figcaption>
            </figure>
            <figure className="hidden rotate-[4deg] md:block">
              <PhoneFrame data={right.data} scale={0.62} />
              <figcaption className="mt-3 text-center font-mono text-xs text-ink-400">
                {right.label}
              </figcaption>
            </figure>
          </div>
        </section>

        <section aria-label="Refract in numbers" className="mx-auto mt-16 max-w-5xl px-5 sm:px-8">
          <dl className="grid grid-cols-2 overflow-hidden rounded-(--radius-pane) border border-white/[0.08] bg-white/[0.02] sm:grid-cols-4">
            {[
              [String(TEMPLATES.length), "templates to start from"],
              [String(LAYOUTS.length), "page layouts"],
              [String(PLATFORM_COUNT), "platforms with their own icon"],
              ["0", "tracking cookies"],
            ].map(([n, label], i) => (
              <div
                key={label}
                className={cn(
                  "grid gap-1 p-5 sm:p-6",
                  i % 2 === 1 && "border-l border-white/[0.06]",
                  i >= 2 && "border-t border-white/[0.06] sm:border-t-0",
                  i === 2 && "sm:border-l",
                )}
              >
                <dt className="order-2 text-sm text-ink-400">{label}</dt>
                <dd className="font-display text-4xl leading-none tracking-tight tabular-nums">
                  {n}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="features" className="mx-auto max-w-5xl scroll-mt-24 px-5 pt-24 sm:px-8">
          <SectionHead
            eyebrow="Features"
            title="Everything a bio link should do"
            text={
              billing.onSale
                ? `And a few things most don't. Nearly all of it is free; ${billing.name} adds the extras.`
                : "And a few things most don't. All of it is in the free plan."
            }
          />
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <Glass className="grid h-full content-start gap-3 p-5">
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-(--accent) [&_svg]:size-[1.125rem]"
                  >
                    {f.icon}
                  </span>
                  <h3 className="font-medium">{f.title}</h3>
                  <p className="text-sm leading-relaxed text-ink-300">{f.text}</p>
                </Glass>
              </li>
            ))}
          </ul>
        </section>

        <section id="layouts" className="mx-auto max-w-5xl scroll-mt-24 px-5 pt-24 sm:px-8">
          <SectionHead
            eyebrow="Layouts"
            title="Pick a shape, then make it yours"
            text="Every layout works with every template, and each one adapts to phones on its own."
          />
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {LAYOUTS.map((l) => (
              <li key={l}>
                <Glass className="grid h-full gap-3 p-3">
                  <span className="rounded-lg bg-ink-950/60 p-2">
                    <LayoutSketch layout={l} />
                  </span>
                  <span className="px-1 pb-1">
                    <span className="block text-sm font-medium">{LAYOUT_INFO[l].name}</span>
                    <span className="block text-xs text-ink-400">{LAYOUT_INFO[l].hint}</span>
                  </span>
                </Glass>
              </li>
            ))}
          </ul>
        </section>

        <section id="privacy" className="mx-auto max-w-5xl scroll-mt-24 px-5 pt-24 sm:px-8">
          <Glass
            prism
            className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center"
          >
            <div>
              <p className="font-mono text-[0.6875rem] tracking-[0.2em] text-(--accent) uppercase">
                Privacy
              </p>
              <h2 className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl">
                Your visitors are guests, not data
              </h2>
              <p className="mt-3 text-pretty text-ink-300">
                Refract follows the GDPR. You still get the numbers that matter; nobody gets
                followed around the web.
              </p>
            </div>
            <ul className="grid gap-3">
              {PRIVACY.map((p) => (
                <li key={p} className="flex items-start gap-3 text-sm text-ink-200">
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-(--accent) text-ink-950"
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </Glass>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-5 pt-24 sm:px-8">
          <SectionHead eyebrow="Questions" title="Good to know" />
          <div className="mt-10 grid gap-2">
            {FAQ.map((f) => (
              <details
                key={f.q}
                className="group glass rounded-(--radius-control) px-5 open:pb-5 [&_summary::-webkit-details-marker]:hidden"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium">
                  {f.q}
                  <Plus
                    className="size-4 shrink-0 text-ink-400 transition-transform group-open:rotate-45"
                    aria-hidden
                  />
                </summary>
                <p className="text-sm leading-relaxed text-ink-300">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="cta-heading" className="mx-auto max-w-5xl px-5 py-24 sm:px-8">
          <div className="relative overflow-hidden rounded-(--radius-pane) border border-white/10 bg-[radial-gradient(120%_120%_at_50%_0%,color-mix(in_oklab,var(--accent)_16%,transparent),transparent_60%)] px-6 py-12 text-center sm:py-16">
            <h2
              id="cta-heading"
              className="font-display text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl"
            >
              Your page is a minute away
            </h2>
            <p className="mx-auto mt-3 max-w-md text-ink-300">
              Pick a name, pick a look, paste your links. Publish when it feels right.
            </p>
            <div className="mt-8 flex flex-col items-center gap-4">
              <ClaimForm id="claim-cta" />
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-sm text-ink-300 hover:text-ink-100"
              >
                Already have a page? Sign in
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
