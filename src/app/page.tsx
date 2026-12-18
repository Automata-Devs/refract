import Link from "next/link";
import { ProfilePreview } from "@/components/profile-preview";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { site } from "@/config/site";

const pillars = [
  {
    label: "01 / Expressive",
    text: "Scenes, glass, motion and type that feel like you — not a template.",
  },
  {
    label: "02 / Safe",
    text: "Every outgoing link is checked. Visitors get a warning before anything shady.",
  },
  {
    label: "03 / Private",
    text: "Cookieless analytics. No banners, no fingerprinting, no ad trackers.",
  },
  { label: "04 / Fast", text: "Server-rendered from the edge. Your page loads before they blink." },
];

export default function Home() {
  return (
    <>
      <Scene />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label={`${site.name} home`}>
          <Logo />
        </Link>
        <nav className="flex items-center gap-1">
          <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm" })}>
            Log in
          </Link>
          <Link href="/signup" className={buttonClass({ variant: "glass", size: "sm" })}>
            Get started
          </Link>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] items-center gap-14 px-5 pt-8 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-16">
        <section className="animate-rise">
          <p className="font-mono text-xs tracking-[0.2em] text-ink-400 uppercase">
            Link-in-bio for people who make things
          </p>
          <h1 className="mt-5 font-display text-[clamp(2.75rem,7vw,5.25rem)] leading-[0.95] tracking-[-0.02em] text-balance">
            Your corner of the internet, <em className="text-(--accent)">refracted.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-ink-300">
            One page for your code, art, streams and drops. Developers, artists, creators and gamers
            use Refract to look as good as the work they ship.
          </p>

          <form action="/signup" method="get" className="mt-9 max-w-md">
            <Glass className="flex items-center gap-1 rounded-[1.125rem] p-1.5">
              <label htmlFor="claim" className="pl-3 font-mono text-sm text-ink-400">
                refract.to/
              </label>
              <input
                id="claim"
                name="username"
                placeholder="yourname"
                autoComplete="username"
                spellCheck={false}
                maxLength={24}
                className="h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-ink-100 outline-none placeholder:text-ink-400"
              />
              <button type="submit" className={buttonClass({ size: "md" })}>
                Claim
              </button>
            </Glass>
            <p className="mt-3 pl-1 text-sm text-ink-400">
              Free forever for one page. No card needed.
            </p>
          </form>
        </section>

        <div className="relative flex justify-center lg:justify-end">
          <div className="animate-rise [animation-delay:150ms] lg:rotate-[1.5deg]">
            <ProfilePreview />
          </div>
        </div>
      </main>

      <section aria-label="Why Refract" className="border-t border-white/[0.06]">
        <dl className="mx-auto grid max-w-6xl gap-px px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {pillars.map((p) => (
            <div key={p.label} className="py-6 sm:py-8 sm:pr-8">
              <dt className="font-mono text-xs tracking-wider text-(--accent)">{p.label}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-ink-300">{p.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 text-sm text-ink-400 sm:px-8">
          <span>© Refract</span>
          <nav aria-label="Legal" className="flex gap-4">
            <Link href="/terms" className="hover:text-ink-200">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-ink-200">
              Privacy
            </Link>
            <Link href="/cookies" className="hover:text-ink-200">
              Cookies
            </Link>
            <Link href="/contact" className="hover:text-ink-200">
              Contact
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
