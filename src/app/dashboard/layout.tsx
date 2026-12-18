import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";
import { getOwnProfile } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { ModerationNotices } from "./moderation-notices";
import { DashboardNav } from "./nav";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser();
  const profile = await getOwnProfile(user.id);
  if (!profile) redirect("/onboarding");
  return (
    <>
      <Scene className="opacity-60" />
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
          <Link href="/dashboard" aria-label="Refract dashboard" className="shrink-0">
            <Logo className="max-sm:[&_span]:sr-only" />
          </Link>
          <DashboardNav />
          <div className="ml-auto flex items-center gap-1">
            {user.role === "admin" ? (
              <Link
                href="/admin"
                className="rounded-lg px-3 py-2 text-sm text-ink-300 hover:bg-white/5 hover:text-ink-100"
              >
                Moderation
              </Link>
            ) : null}
            <Link
              href={`/${profile.slug}`}
              target="_blank"
              className="hidden rounded-lg px-3 py-2 font-mono text-xs text-ink-300 hover:bg-white/5 hover:text-ink-100 sm:block"
            >
              refract.to/{profile.slug} ↗
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <ModerationNotices userId={user.id} />
        {children}
      </div>
    </>
  );
}
