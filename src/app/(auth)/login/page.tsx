import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Alert } from "@/components/ui/alert";
import { safeNext } from "@/lib/safe-next";
import { enabledProviders } from "@/server/oauth";
import { getSession } from "@/server/session";
import { humanCheckKey } from "@/server/turnstile";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

const notices: Record<string, { tone: "error" | "success"; text: string }> = {
  suspended: { tone: "error", text: "This account has been suspended." },
  link: { tone: "error", text: "That email link is invalid. Request a new one below." },
  reset: { tone: "success", text: "Password updated. Log in with your new password." },
  deleted: { tone: "success", text: "Your account and page have been deleted." },
  INVITE_REQUIRED: {
    tone: "error",
    text: "There's no Refract account for that login yet, and sign-ups are invite-only during the closed beta. Join the waitlist on the sign-up page.",
  },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  if (await getSession()) redirect(next);
  const notice =
    typeof params.error === "string"
      ? (notices[params.error] ??
        ({ tone: "error", text: "That sign-in didn't work. Please try again." } as const))
      : typeof params.notice === "string"
        ? notices[params.notice]
        : undefined;
  return (
    <AuthCard
      title="Log in to Refract"
      subtitle="Use your Refract account. Discord login opens on discord.com, so never enter your Discord password here."
      footer={
        <>
          New here?{" "}
          <Link
            href="/signup"
            className="text-ink-100 underline decoration-white/30 underline-offset-4 hover:decoration-current"
          >
            Claim your page
          </Link>
        </>
      }
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.text}
        </Alert>
      ) : null}
      <OAuthButtons providers={enabledProviders()} next={next} errorURL="/login" />
      <LoginForm next={next} siteKey={humanCheckKey()} />
    </AuthCard>
  );
}
