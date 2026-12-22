import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AuthCard } from "@/components/auth-card";
import { humanCheckKey } from "@/server/turnstile";
import { VerifyCode } from "./verify-code";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

export default async function VerifyEmailPage() {
  await connection(); // the check's key belongs to the running site, not to the build
  return (
    <AuthCard
      title="Check your inbox"
      subtitle="We emailed you a 6-digit code. Enter it below to finish creating your account."
      footer={
        <Link href="/login" className="hover:text-ink-100">
          Back to log in
        </Link>
      }
    >
      <VerifyCode siteKey={humanCheckKey()} />
    </AuthCard>
  );
}
