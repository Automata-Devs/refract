import { inClosedBeta } from "@/config/early-access";
import Link from "next/link";
import { DiscordBanner } from "@/components/discord-banner";
import { BetaTag } from "@/components/beta-tag";
import { Logo } from "@/components/logo";
import { SignedIn } from "@/components/site/signed-in";
import { buttonClass } from "@/components/ui/button";
import { billing } from "@/config/billing";
import { site } from "@/config/site";

const SECTIONS = [
  ["Try it", "/#try"],
  ["Features", "/#features"],
  ["Privacy", "/#privacy"],
  ...(billing.onSale ? ([["Pricing", "/pricing"]] as const) : []),
  ["Questions", "/#faq"],
] as const;

/** The bar at the top of the marketing, legal and sign-in pages. */
export function SiteHeader() {
  return (
    <>
      <DiscordBanner />
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-ink-950">
        <div className="mx-auto flex h-14 max-w-[84rem] items-center gap-2 pr-3 pl-5 sm:px-8">
          <Link href="/" aria-label={`${site.name} home`} className="shrink-0">
            <Logo />
          </Link>
          {/* The narrowest phones have no room for it next to both buttons. */}
          <BetaTag className="ml-2 max-[23rem]:hidden" />
          <nav aria-label="Sections" className="ml-4 hidden items-center gap-1 md:flex">
            {SECTIONS.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="rounded-lg px-2 py-2 text-sm whitespace-nowrap text-ink-300 transition-colors hover:bg-white/[0.05] hover:text-ink-100 lg:px-3"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <SignedIn
              fallback={
                <>
                  <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm" })}>
                    Log in
                  </Link>
                  <Link href="/signup" className={buttonClass({ size: "sm" })}>
                    {inClosedBeta() ? "Join the waitlist" : "Get started"}
                  </Link>
                </>
              }
            >
              <Link href="/dashboard" className={buttonClass({ size: "sm" })}>
                Dashboard
              </Link>
            </SignedIn>
          </div>
        </div>
      </header>
    </>
  );
}
