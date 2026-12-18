import { siDiscord, siInstagram, siX, siYoutube, type SimpleIcon } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { cn } from "@/lib/cn";
import { socials } from "@/config/socials";

const NETWORKS: { key: keyof typeof socials; label: string; icon: SimpleIcon }[] = [
  { key: "youtube", label: "YouTube", icon: siYoutube },
  { key: "x", label: "X", icon: siX },
  { key: "instagram", label: "Instagram", icon: siInstagram },
  { key: "discord", label: "Discord server", icon: siDiscord },
];

/** Refract on YouTube, X, Instagram and Discord. Renders nothing until a link is set. */
export function SocialLinks({
  className,
  size = "md",
  itemClassName,
}: {
  className?: string;
  size?: "sm" | "md";
  /** Colours for each icon button; defaults suit the site's dark glass. */
  itemClassName?: string;
}) {
  const set = NETWORKS.filter((n) => socials[n.key]);
  if (!set.length) return null;
  return (
    <ul aria-label="Refract on social media" className={cn("flex items-center gap-1.5", className)}>
      {set.map((n) => (
        <li key={n.key}>
          <a
            href={socials[n.key]!}
            target="_blank"
            rel="noopener noreferrer me"
            className={cn(
              "grid place-items-center rounded-full border transition-colors",
              size === "sm" ? "size-8" : "size-9",
              itemClassName ??
                "border-white/[0.08] bg-white/[0.04] text-ink-300 hover:border-white/20 hover:bg-white/[0.08] hover:text-ink-100",
            )}
          >
            <BrandIcon icon={n.icon} className={size === "sm" ? "size-3.5" : "size-4"} />
            <span className="sr-only">Refract on {n.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
