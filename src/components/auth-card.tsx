import type { ReactNode } from "react";
import { Glass } from "@/components/ui/glass";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full max-w-[25rem] animate-rise">
      <Glass prism className="p-6 sm:p-8">
        <h1 className="font-display text-4xl tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm leading-relaxed text-ink-300">{subtitle}</p> : null}
        <div className="mt-7">{children}</div>
      </Glass>
      {footer ? <div className="mt-5 text-center text-sm text-ink-400">{footer}</div> : null}
    </div>
  );
}
