import { inEarlyAccess } from "@/config/early-access";
import { cn } from "@/lib/cn";

/** The "Beta" pill next to the logo while Refract is in early access. Renders nothing after. */
export function BetaTag({ className }: { className?: string }) {
  if (!inEarlyAccess()) return null;
  return (
    <span
      title="Refract is in early access"
      className={cn(
        "inline-flex shrink-0 rounded-full bg-[linear-gradient(90deg,#ff6b8a,#ffc24d,#4ff0b4,#7cc4ff,#a78bfa)] p-px",
        className,
      )}
    >
      <span className="rounded-full bg-ink-950 px-1.5 py-px font-mono text-[0.625rem] leading-4 font-medium tracking-[0.12em] text-ink-100 uppercase">
        Beta
      </span>
    </span>
  );
}
