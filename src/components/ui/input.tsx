import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3.5 text-base text-ink-100 sm:text-[0.9375rem]",
        "transition-colors duration-150 outline-none placeholder:text-ink-400",
        "hover:border-white/15 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20 focus-visible:outline-none",
        "disabled:opacity-50 aria-invalid:border-danger/70 aria-invalid:ring-danger/20",
        className,
      )}
      {...props}
    />
  );
}

type FieldProps = ComponentProps<"input"> & { label: string; hint?: ReactNode; error?: string };

/** Label + input + hint/error wired together for screen readers. */
export function Field({ label, hint, error, id, className, ...props }: FieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-medium text-ink-200">
        {label}
      </label>
      <Input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-ink-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
