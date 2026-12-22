import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const variants = {
  primary:
    "bg-(--accent) text-ink-950 font-medium hover:bg-[color-mix(in_oklab,var(--accent)_88%,white)]",
  /** The quiet one: a filled grey, readable over anything. */
  glass: "border border-white/10 bg-ink-800 text-ink-100 hover:border-white/20 hover:bg-ink-700",
  ghost: "text-ink-300 hover:bg-white/5 hover:text-ink-100",
  danger: "bg-danger/90 text-ink-950 font-medium hover:bg-danger",
} as const;

const sizes = {
  sm: "h-9 px-3.5 text-sm gap-1.5",
  md: "h-11 px-5 text-[0.9375rem] gap-2",
  lg: "h-13 px-6 text-base gap-2.5",
} as const;

export type ButtonStyle = { variant?: keyof typeof variants; size?: keyof typeof sizes };

/** Class string for anything that should look like a button (e.g. a <Link>). */
export function buttonClass(
  { variant = "primary", size = "md" }: ButtonStyle = {},
  className?: string,
) {
  return cn(
    "inline-flex shrink-0 items-center justify-center rounded-(--radius-control) whitespace-nowrap select-none",
    "transition-[transform,filter,background-color,border-color,color] duration-200 ease-(--ease-spring)",
    "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & ButtonStyle) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}
