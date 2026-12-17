import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Logo } from "@/components/logo";
import { ProfileView } from "@/components/profile/profile-view";
import { ViewBeacon } from "@/components/profile/view-beacon";
import { ProfileBackground } from "@/components/profile/profile-background";
import { site } from "@/config/site";
import { themeVars } from "@/lib/themes";
import { readTheme } from "@/lib/validation/theme";
import { usernameSchema } from "@/lib/validation/username";
import { getPublicProfile } from "@/server/profiles";

const load = cache(async (raw: string) => {
  const slug = usernameSchema.safeParse(decodeURIComponent(raw));
  return slug.success ? getPublicProfile(slug.data) : null;
});

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const p = await load((await params).username);
  if (!p) return { title: "Page not found", robots: { index: false } };
  const description = p.bio || `${p.displayName} on ${site.name}`;
  return {
    title: `${p.displayName} (@${p.slug})`,
    description,
    alternates: { canonical: `/${p.slug}` },
    openGraph: {
      type: "profile",
      title: p.displayName,
      description,
      url: `/${p.slug}`,
      username: p.slug,
    },
    twitter: { card: "summary", title: p.displayName, description },
  };
}

export default async function PublicProfile({ params }: PageProps<"/[username]">) {
  const p = await load((await params).username);
  if (!p) notFound();
  const theme = readTheme(p.theme);
  return (
    <div style={themeVars(theme)} className="flex flex-1 flex-col">
      <ProfileBackground theme={theme} />
      <ViewBeacon profileId={p.id} />
      <main className="flex flex-1 flex-col items-center px-4 pt-10 pb-12 sm:pt-16">
        <ProfileView data={{ ...p, theme }} />
        <Link
          href="/"
          className="mt-10 rounded-full border border-(--p-border) bg-(--p-surface) px-3.5 py-2 opacity-80 backdrop-blur-md transition-opacity hover:opacity-100"
          aria-label={`Made with ${site.name}`}
        >
          <Logo className="text-(--p-text) [&_span]:text-sm" />
        </Link>
      </main>
    </div>
  );
}
