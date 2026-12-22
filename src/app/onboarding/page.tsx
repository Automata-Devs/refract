import { MiniFooter } from "@/components/site/mini-footer";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { DiscordBanner } from "@/components/discord-banner";
import { Scene } from "@/components/scene";
import { getOwnProfile } from "@/server/profiles";
import { requireUser } from "@/server/session";
import { humanCheckKey } from "@/server/turnstile";
import { ClaimForm } from "./claim-form";

export const metadata: Metadata = { title: "Choose your username", robots: { index: false } };

export default async function OnboardingPage() {
  const user = await requireUser();
  if (await getOwnProfile(user.id)) redirect("/dashboard");
  return (
    <>
      <Scene />
      <DiscordBanner />
      <main className="flex flex-1 items-center justify-center px-5 py-16">
        <AuthCard
          title="Pick your username"
          subtitle="This becomes your page's address. You can't share it with anyone else."
        >
          <ClaimForm siteKey={humanCheckKey()} />
        </AuthCard>
      </main>
      <MiniFooter />
    </>
  );
}
