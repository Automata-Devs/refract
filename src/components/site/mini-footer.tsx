import Link from "next/link";
import { SocialLinks } from "./social-links";

/** The slim footer under focused screens (sign-in, onboarding): legal links and our socials. */
export function MiniFooter() {
  return (
    <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 px-5 pb-6 text-xs text-ink-400">
      <nav aria-label="Legal" className="flex gap-4 [&_a:hover]:text-ink-100">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/contact">Contact</Link>
      </nav>
      <SocialLinks size="sm" />
    </footer>
  );
}
