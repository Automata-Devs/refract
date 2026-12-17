import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { ProfilePreview } from "@/components/profile-preview";
import { Scene } from "@/components/scene";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

const swatches = ["950", "900", "800", "700", "600", "500", "400", "300", "200", "100"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-white/[0.06] py-10 md:grid-cols-[12rem_1fr]">
      <h2 className="font-mono text-xs tracking-wider text-ink-400 uppercase">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

/** Internal living style guide. Not available in production. */
export default function DesignSystem() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <Scene />
      <main className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
        <Logo />
        <h1 className="mt-8 font-display text-6xl tracking-tight">Design system</h1>
        <p className="mt-3 max-w-lg text-ink-300">
          Tokens and primitives for Refract. Glass is used selectively.
        </p>

        <Section title="Colour">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {swatches.map((s) => (
              <div key={s}>
                <div
                  className="h-14 rounded-lg border border-white/10"
                  style={{ background: `var(--color-ink-${s})` }}
                />
                <p className="mt-1 font-mono text-[0.625rem] text-ink-400">ink-{s}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            {["lumen", "signal", "success", "danger", "paper"].map((c) => (
              <div key={c} className="flex-1">
                <div className="h-14 rounded-lg" style={{ background: `var(--color-${c})` }} />
                <p className="mt-1 font-mono text-[0.625rem] text-ink-400">{c}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Type">
          <p className="font-display text-5xl tracking-tight">Instrument Serif — display</p>
          <p className="mt-3 text-xl font-semibold tracking-tight">
            Geist Sans — headings &amp; interface
          </p>
          <p className="mt-2 text-ink-300">
            Body copy sits at 15–17px with relaxed leading for comfortable reading on glass.
          </p>
          <p className="mt-2 font-mono text-sm text-ink-400">
            Geist Mono — data, handles, labels · 12,480 views
          </p>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="glass">Glass</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Delete</Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Inputs">
          <div className="grid max-w-sm gap-4">
            <Field
              label="Display name"
              placeholder="Nova Lin"
              hint="Shown at the top of your page."
            />
            <Field label="Username" defaultValue="adm1n" error="This username is not available" />
          </div>
        </Section>

        <Section title="Surfaces">
          <div className="grid gap-4 sm:grid-cols-2">
            <Glass className="p-6">
              <p className="font-medium">Glass pane</p>
              <p className="mt-1 text-sm text-ink-300">Move your pointer across it.</p>
            </Glass>
            <Glass prism className="p-6">
              <p className="font-medium">Glass + prism edge</p>
              <p className="mt-1 text-sm text-ink-300">
                For the one element that should draw the eye.
              </p>
            </Glass>
          </div>
          <div className="mt-4 flex gap-2">
            <Badge>Free</Badge>
            <Badge className="text-(--accent)">Pro</Badge>
          </div>
        </Section>

        <Section title="Composition">
          <ProfilePreview />
        </Section>
      </main>
    </>
  );
}
