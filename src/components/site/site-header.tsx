import { inClosedBeta } from "@/config/early-access";
import Link from "next/link";
import { DiscordBanner } from "@/components/discord-banner";
import { BetaTag } from "@/components/beta-tag";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { billing } from "@/config/billing";
import { site } from "@/config/site";

const SECTIONS = [
  ["Features", "/#features"],
  ["Layouts", "/#layouts"],
  ...(billing.onSale
    ? ([["Pricing", "/pricing"]] as const)
    : ([["Privacy", "/#privacy"]] as const)),
  ["FAQ", "/#faq"],
] as const;

/** The floating bar at the top of the marketing, legal and sign-in pages. */
export function SiteHeader() {
  return (
    <>
      <DiscordBanner />
      <header className="sticky top-3 z-40 mt-3 px-3 sm:top-4 sm:mt-4 sm:px-5">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 rounded-2xl border border-white/10 bg-ink-950/70 pr-2 pl-4 shadow-[0_18px_40px_-20px_rgb(0_0_0/0.8)] backdrop-blur-xl">
          <Link href="/" aria-label={`${site.name} home`} className="shrink-0">
            <Logo />
          </Link>
          <BetaTag className="ml-2" />
          <nav aria-label="Sections" className="ml-4 hidden items-center gap-1 md:flex">
            {SECTIONS.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="rounded-lg px-3 py-2 text-sm text-ink-300 transition-colors hover:bg-white/[0.05] hover:text-ink-100"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm" })}>
              Log in
            </Link>
            <Link href="/signup" className={buttonClass({ size: "sm" })}>
              {inClosedBeta() ? "Join the waitlist" : "Get started"}
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
