import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";
import { openReportCount } from "@/server/admin";
import { requireAdmin } from "@/server/session";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const me = await requireAdmin();
  const open = await openReportCount();
  return (
    <div className="relative flex min-h-dvh flex-col">
      <Scene className="opacity-40" />
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2">
            <Logo />{" "}
            <span className="rounded-md border border-(--accent)/40 px-1.5 py-0.5 font-mono text-[0.625rem] tracking-wider text-(--accent) uppercase">
              Admin
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-ink-400 sm:inline">
              Signed in as <span className="text-ink-200">@{me.username}</span>
            </span>
            <Link
              href="/dashboard"
              className="rounded-lg px-3 py-2 text-ink-300 hover:bg-white/5 hover:text-ink-100"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:py-8">
        <aside className="min-w-0">
          <AdminNav openReports={open} />
        </aside>
        <main className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
