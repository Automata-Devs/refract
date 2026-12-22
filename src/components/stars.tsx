import { cn } from "@/lib/cn";

const STAR = "M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.6 9.4l6.6-.8Z";

/** One star, filled from the left by `fill` (0 to 1). Decorative: say the number in text. */
export function Star({ fill, className }: { fill: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4", className)}>
      <path d={STAR} className="fill-white/15" />
      {fill > 0 ? (
        <svg width={24 * Math.min(1, fill)} height="24" className="overflow-hidden">
          <path d={STAR} className="fill-(--accent)" />
        </svg>
      ) : null}
    </svg>
  );
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden className="inline-flex gap-0.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={value - i} className={className} />
      ))}
    </span>
  );
}
