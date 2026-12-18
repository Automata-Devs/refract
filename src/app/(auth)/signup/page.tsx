import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { OAuthButtons } from "@/components/oauth-buttons";
import { enabledProviders } from "@/server/oauth";
import { getSession } from "@/server/session";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your page", robots: { index: false } };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getSession()) redirect("/dashboard");
  const { username } = await searchParams;
  return (
    <AuthCard
      title="Claim your page"
      subtitle="Free forever for one page. Takes about a minute."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-ink-100 underline decoration-white/30 underline-offset-4 hover:decoration-current"
          >
            Log in
          </Link>
        </>
      }
    >
      <OAuthButtons providers={enabledProviders()} next="/dashboard" />
      <SignupForm initialUsername={typeof username === "string" ? username.slice(0, 24) : ""} />
    </AuthCard>
  );
}
