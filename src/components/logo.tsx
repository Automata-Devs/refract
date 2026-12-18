import { useId } from "react";
import { cn } from "@/lib/cn";

/**
 * The Facet mark: a prism whose three faces run through the spectrum. The left face is shaded so
 * it still reads as a solid prism; the outline follows the text colour.
 */
export function LogoMark({ className }: { className?: string }) {
  // Gradient ids must be unique per instance: a page can hold several marks, some of them hidden.
  const id = useId().replace(/[^\w-]/g, "");
  const url = (face: string) => `url(#${id}-${face})`;
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient
          id={`${id}-r`}
          gradientUnits="userSpaceOnUse"
          x1="24"
          y1="5"
          x2="43"
          y2="38"
        >
          <stop stopColor="#ff6b6b" />
          <stop offset=".55" stopColor="#ffc24d" />
          <stop offset="1" stopColor="#d4ff4f" />
        </linearGradient>
        <linearGradient
          id={`${id}-b`}
          gradientUnits="userSpaceOnUse"
          x1="43"
          y1="38"
          x2="5"
          y2="38"
        >
          <stop stopColor="#4ff0b4" />
          <stop offset=".5" stopColor="#7cc4ff" />
          <stop offset="1" stopColor="#8f7bff" />
        </linearGradient>
        <linearGradient id={`${id}-l`} gradientUnits="userSpaceOnUse" x1="5" y1="38" x2="24" y2="5">
          <stop stopColor="#a78bfa" />
          <stop offset=".5" stopColor="#e879d8" />
          <stop offset="1" stopColor="#ff6b8a" />
        </linearGradient>
      </defs>
      <path d="M24 5 24 27 5 38Z" fill={url("l")} />
      <path d="M24 5 24 27 5 38Z" fill="#07080a" fillOpacity=".45" />
      <path d="M24 5 43 38 24 27Z" fill={url("r")} />
      <path d="M5 38H43L24 27Z" fill={url("b")} />
      <path d="M24 5 43 38H5Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

/** Wordmark with the Facet mark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-ink-100", className)}>
      <LogoMark className="size-6" />
      <span className="font-display text-[1.375rem] leading-none tracking-tight">Refract</span>
    </span>
  );
}
