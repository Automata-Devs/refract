import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/server/session";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = { title: "Two-step login", robots: { index: false } };

export default async function TwoFactorPage({ searchParams }: PageProps<"/two-factor">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  if (await getSession()) redirect(next);
  return (
    <AuthCard
      title="One more step"
      footer={
        <Link
          href="/login"
          className="text-ink-100 underline decoration-white/30 underline-offset-4 hover:decoration-current"
        >
          Back to log in
        </Link>
      }
    >
      <TwoFactorForm next={next} />
    </AuthCard>
  );
}
