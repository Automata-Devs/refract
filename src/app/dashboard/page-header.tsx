import type { ReactNode } from "react";

/** Title row shared by every dashboard screen. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-3">
      <div className="min-w-0">
        <h1 className="font-display text-4xl leading-none tracking-tight">{title}</h1>
        {description ? <p className="mt-2 max-w-xl text-sm text-ink-300">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}
