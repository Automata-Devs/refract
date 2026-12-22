import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AuthCard } from "@/components/auth-card";
import { humanCheckKey } from "@/server/turnstile";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function ForgotPasswordPage() {
  await connection(); // the check's key belongs to the running site, not to the build
  return (
    <AuthCard
      title="Reset password"
      subtitle="Enter your email and we'll send you a link to choose a new password."
      footer={
        <Link href="/login" className="hover:text-ink-100">
          Back to log in
        </Link>
      }
    >
      <ForgotForm siteKey={humanCheckKey()} />
    </AuthCard>
  );
}
