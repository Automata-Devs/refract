import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Alert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success" | "info";
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-(--radius-control) border px-3.5 py-3 text-sm leading-relaxed",
        tone === "error" && "border-danger/30 bg-danger/10 text-[#ffc2c8]",
        tone === "success" && "border-success/30 bg-success/10 text-[#c3f5da]",
        tone === "info" && "border-white/10 bg-white/[0.04] text-ink-200",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
