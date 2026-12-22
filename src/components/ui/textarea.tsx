import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = ComponentProps<"textarea"> & { label: string; hint?: ReactNode; error?: string };

export function TextareaField({ label, hint, error, id, className, ...props }: Props) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={fieldId} className="text-sm font-medium text-ink-200">
        {label}
      </label>
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className="min-h-24 w-full resize-y rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3.5 py-2.5 text-base leading-relaxed text-ink-100 outline-none placeholder:text-ink-400 hover:border-white/15 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20 aria-invalid:border-danger/70 sm:text-[0.9375rem]"
        {...props}
      />
      {error ? (
        <p id={`${fieldId}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-sm text-ink-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
