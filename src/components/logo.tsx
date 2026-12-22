import { cn } from "@/lib/cn";

/**
 * The Facet mark: a prism drawn as a see-through skeleton. The outline and its three inner edges
 * follow the text colour, so the mark sits on any surface.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
      aria-hidden
    >
      <path d="M24 5 43 38H5Z" strokeWidth="2.6" />
      <path d="M24 5V27M5 38 24 27 43 38" strokeWidth="1.8" />
    </svg>
  );
}

/** Wordmark with the Facet mark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 align-top text-ink-100", className)}>
      <LogoMark className="size-6" />
      <span className="font-display text-[1.375rem] leading-none tracking-tight">Refract</span>
    </span>
  );
}
