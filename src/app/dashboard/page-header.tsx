import type { ReactNode } from "react";

/** Title row shared by every dashboard screen. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-white/[0.06] pb-5">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 font-mono text-[0.6875rem] tracking-[0.16em] text-ink-400 uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-3xl leading-none tracking-tight sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-xl text-sm text-ink-400">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}
