import { BadgeArt } from "@/components/profile/badges";
import { billing } from "@/config/billing";
import { cn } from "@/lib/cn";

/** Small pill that marks an option as part of Refract Prism. */
export function PlusTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-(--accent)/40 bg-(--accent)/10 px-1.5 py-px text-[0.6875rem] font-semibold text-(--accent)",
        className,
      )}
    >
      <BadgeArt badge="prism" className="size-3" />
      {billing.name}
    </span>
  );
}
