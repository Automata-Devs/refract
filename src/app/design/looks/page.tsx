import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileBackground } from "@/components/profile/profile-background";
import { bleedsToEdge, ProfileView } from "@/components/profile/profile-view";
import { SHOWCASE } from "@/config/showcase";
import { cn } from "@/lib/cn";
import { TEMPLATES, themeVars } from "@/lib/themes";

export const metadata: Metadata = { title: "Looks", robots: { index: false, follow: false } };

/** Every template with fitting content, at phone size. ?only=a,b&w=900 narrows it down. */
export default async function Looks({ searchParams }: PageProps<"/design/looks">) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const only = typeof q.only === "string" ? q.only.split(",") : null;
  const width = Number(q.w) || 375;
  return (
    <main className="flex flex-wrap gap-6 p-6">
      {TEMPLATES.filter((t) => !only || only.includes(t.id)).map((t) => {
        const who = SHOWCASE.find((s) => s.id === t.for[0])!;
        return (
          <figure key={t.id} id={t.id}>
            <div
              className={cn(
                "relative isolate overflow-hidden",
                !bleedsToEdge(t.full) && "px-4 pt-10",
              )}
              style={{ ...themeVars(t.full), width, height: Number(q.h) || 760 }}
            >
              <ProfileBackground theme={t.full} contained />
              <ProfileView preview data={{ ...who.data, theme: t.full }} />
            </div>
            <figcaption className="mt-2 text-sm">{t.name}</figcaption>
          </figure>
        );
      })}
    </main>
  );
}
