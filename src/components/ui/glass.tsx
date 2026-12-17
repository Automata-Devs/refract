import type { ComponentProps, ElementType } from "react";
import { cn } from "@/lib/cn";

type GlassProps<T extends ElementType> = {
  as?: T;
  /** Adds the spectral top edge. Use on the one or two panes that should draw the eye. */
  prism?: boolean;
} & ComponentProps<T>;

export function Glass<T extends ElementType = "div">({
  as,
  prism,
  className,
  ...props
}: GlassProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag
      data-specular=""
      className={cn("glass rounded-(--radius-pane)", prism && "glass-prism", className)}
      {...props}
    />
  );
}
