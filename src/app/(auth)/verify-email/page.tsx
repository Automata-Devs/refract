import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { ResendVerification } from "./resend";

export const metadata: Metadata = { title: "Check your inbox", robots: { index: false } };

export default function VerifyEmailPage() {
  return (
    <AuthCard
      title="Check your inbox"
      subtitle="We sent you a link to confirm your email. Open it on this device and you'll land straight in your dashboard."
      footer={
        <Link href="/login" className="hover:text-ink-100">
          Back to log in
        </Link>
      }
    >
      <ResendVerification />
    </AuthCard>
  );
}
