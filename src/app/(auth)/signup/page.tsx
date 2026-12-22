import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Alert } from "@/components/ui/alert";
import { earlyAccess, inClosedBeta, inEarlyAccess } from "@/config/early-access";
import { INVITE_COOKIE, inviteIsValid } from "@/server/invites";
import { enabledProviders } from "@/server/oauth";
import { getSession } from "@/server/session";
import { humanCheckKey } from "@/server/turnstile";
import { ClosedBeta } from "./closed-beta";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your page", robots: { index: false } };

const loginFooter = (
  <>
    Already have an account?{" "}
    <Link
      href="/login"
      className="text-ink-100 underline decoration-white/30 underline-offset-4 hover:decoration-current"
    >
      Log in
    </Link>
  </>
);

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getSession()) redirect("/dashboard");
  const sp = await searchParams;
  const username = typeof sp.username === "string" ? sp.username.slice(0, 24) : "";
  const error = typeof sp.error === "string" ? sp.error : null;
  const closed = inClosedBeta();
  const invited = closed && (await inviteIsValid((await cookies()).get(INVITE_COOKIE)?.value));

  if (closed && !invited) {
    return (
      <AuthCard
        title="Join the waitlist"
        subtitle="Refract is in closed beta. Leave your email and we'll send you an invite as spots open up."
        footer={loginFooter}
      >
        <ClosedBeta
          initialUsername={username}
          siteKey={humanCheckKey()}
          notice={typeof sp.invite === "string" ? sp.invite : error}
          discordHref={earlyAccess.discordInvite}
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Claim your page"
      subtitle={
        inEarlyAccess()
          ? "Takes about a minute. Join during early access and you keep the Early supporter badge."
          : "Free forever for one page. Takes about a minute."
      }
      footer={loginFooter}
    >
      {invited ? (
        <Alert tone="success" className="mb-5">
          You&apos;re invited to the closed beta. Welcome in.
        </Alert>
      ) : null}
      {error ? (
        <Alert className="mb-5">That sign-up didn&apos;t work. Please try again.</Alert>
      ) : null}
      <OAuthButtons providers={enabledProviders()} next="/dashboard" errorURL="/signup" />
      <SignupForm initialUsername={username} siteKey={humanCheckKey()} />
    </AuthCard>
  );
}
