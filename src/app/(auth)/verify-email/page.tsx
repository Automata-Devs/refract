import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { VerifyCode } from "./verify-code";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

export default function VerifyEmailPage() {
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
      <VerifyCode />
    </AuthCard>
  );
}
