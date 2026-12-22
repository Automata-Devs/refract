import Link from "next/link";
import { DidYouMean } from "@/components/did-you-mean";
import { Logo } from "@/components/logo";
import { MiniFooter } from "@/components/site/mini-footer";
import { buttonClass } from "@/components/ui/button";

/** Three empty panes: the homepage's hero with nobody in it. */
function EmptyPanes() {
  return (
    <div
      aria-hidden
      style={{ "--slant": "-9deg" } as React.CSSProperties}
      className="flex h-40 gap-2 px-5 sm:h-56 lg:h-[24rem] lg:gap-3 lg:px-10"
    >
      {[1, 2.6, 1].map((grow, i) => (
        <span
          key={i}
          style={{ flexGrow: grow, "--i": i } as React.CSSProperties}
          className="shard basis-0 rounded-lg border border-dashed border-white/20"
        />
      ))}
    </div>
  );
}

export function MissingPage({
  title,
  children,
  action,
  prebuilt,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
  /** A second way out, next to the homepage. */
  action?: React.ReactNode;
  /** Built ahead of time, so the address is only known in the browser. */
  prebuilt?: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="px-5 py-5 sm:px-8">
        <Link href="/" aria-label="Refract home" className="inline-flex min-h-10 items-center">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto grid w-full max-w-[72rem] flex-1 content-center items-center gap-12 px-5 pt-6 pb-20 sm:px-8 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.98] tracking-tight text-balance [overflow-wrap:anywhere]">
            {title}
          </h1>
          <div className="mt-5 max-w-[46ch] text-ink-300">
            <DidYouMean prebuilt={prebuilt} />
            {children}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            {action}
            <Link href="/" className={buttonClass({ variant: action ? "glass" : "primary" })}>
              Go to the homepage
            </Link>
          </div>
        </div>
        <EmptyPanes />
      </main>
      <MiniFooter />
    </div>
  );
}
