import type { ComponentProps, ElementType } from "react";
import { cn } from "@/lib/cn";

type GlassProps<T extends ElementType> = {
  as?: T;
  /** A slightly brighter edge, for the one pane on a screen that should draw the eye. */
  prism?: boolean;
} & ComponentProps<T>;

/** A flat panel. (The name is from when these were glass; profiles still use the real `.glass`.) */
export function Glass<T extends ElementType = "div">({
  as,
  prism,
  className,
  ...props
}: GlassProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag className={cn("panel rounded-2xl", prism && "border-white/15", className)} {...props} />
  );
}
