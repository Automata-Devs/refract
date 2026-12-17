"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const items = [
  { href: "/dashboard", label: "Page" },
  { href: "/dashboard/analytics", label: "Analytics" },
  { href: "/dashboard/settings", label: "Settings" },
] as const;

export function DashboardNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1" aria-label="Dashboard">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={path === i.href ? "page" : undefined}
          className={cn(
            "rounded-lg px-2.5 py-2 text-sm text-ink-400 transition-colors hover:text-ink-100 sm:px-3",
            path === i.href && "bg-white/[0.06] text-ink-100",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
