import { cn } from "@/lib/cn";

/** Wordmark with a faceted prism glyph: one beam in, a split spectrum out. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-ink-100", className)}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path
          d="M12 3 21 19H3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M2 12.5h7.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity=".55"
        />
        <path d="m14.6 11 7.4-2.2" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="m14.9 12.6 7.1.4"
          stroke="#7cc4ff"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity=".85"
        />
        <path
          d="m15.1 14.2 6.6 3"
          stroke="#ff8a6b"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity=".75"
        />
      </svg>
      <span className="font-display text-[1.375rem] leading-none tracking-tight">Refract</span>
    </span>
  );
}
