import Link from "next/link";
import { CookieSettingsButton } from "@/components/cookie-consent";
import { Logo } from "@/components/logo";
import { billing } from "@/config/billing";
import { legal } from "@/config/legal";
import { SocialLinks } from "./social-links";

const COLUMNS = [
  {
    title: "Product",
    label: "Product",
    links: [
      ["What is Refract?", "/about"],
      ["Features", "/#features"],
      ["Layouts", "/#layouts"],
      ["Questions", "/#faq"],
      ...(billing.onSale ? ([["Pricing", "/pricing"]] as const) : []),
      ["Badges", "/badges"],
      ["Get verified", "/dashboard/apply"],
      ["Join the team", "/dashboard/apply/staff"],
      ["Create a page", "/signup"],
    ],
  },
  {
    title: "Legal",
    label: "Legal",
    links: [
      ["Terms", "/terms"],
      ["Rules", "/rules"],
      ["Privacy", "/privacy"],
      ["Cookies", "/cookies"],
    ],
  },
  {
    title: "Contact",
    label: "Contact",
    links: [
      ["Contact form", "/contact"],
      ...(legal.contactEmail ? ([["Email us", `mailto:${legal.contactEmail}`]] as const) : []),
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-white/[0.06] bg-ink-950/60">
      <div className="mx-auto grid max-w-5xl grid-cols-3 gap-x-4 gap-y-8 px-5 py-9 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] sm:px-8 sm:py-10">
        <div className="col-span-3 grid content-start gap-3 sm:col-span-1">
          <Logo />
          <p className="max-w-xs text-sm text-ink-400">
            One page for everything you make. No tracking cookies, no stored IP addresses.
          </p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.label} className="grid content-start gap-2">
            <p className="font-mono text-[0.6875rem] tracking-[0.16em] text-ink-400 uppercase">
              {c.title}
            </p>
            {c.links.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="w-fit text-sm text-ink-300 transition-colors hover:text-ink-100"
              >
                {label}
              </Link>
            ))}
            {c.title === "Legal" ? (
              <CookieSettingsButton className="w-fit text-left text-sm text-ink-300 transition-colors hover:text-ink-100" />
            ) : null}
          </nav>
        ))}
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <p className="text-xs text-ink-400">
            © {new Date().getFullYear()} {legal.operator}
          </p>
          <SocialLinks size="sm" />
        </div>
      </div>
    </footer>
  );
}
