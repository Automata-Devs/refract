import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { MiniFooter } from "@/components/site/mini-footer";
import { Scene } from "@/components/scene";
import { Glass } from "@/components/ui/glass";
import { REPORT_REASONS } from "@/lib/validation/report";
import { APPEAL_DAYS } from "@/lib/moderation";
import { appealable } from "@/server/appeals";
import { getSession } from "@/server/session";
import { AppealForm } from "./appeal-form";

export const metadata: Metadata = { title: "Appeal a decision", robots: { index: false } };

const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

export default async function AppealPage({ params }: PageProps<"/moderation/appeal/[id]">) {
  const session = await getSession();
  const { id } = await params;
  if (!session) redirect(`/login?next=${encodeURIComponent(`/moderation/appeal/${id}`)}`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const check = await appealable(session.user.id, id);
  if (!check.ok && check.reason === "That decision doesn't exist.") notFound();
  return (
    <>
      <Scene />
      <header className="mx-auto flex w-full max-w-2xl items-center px-5 pt-6">
        <Logo />
      </header>
      <main className="mx-auto grid w-full max-w-2xl flex-1 gap-6 px-5 py-10">
        <Glass prism as="section" aria-labelledby="appeal-title" className="grid gap-6 p-6 sm:p-8">
          <div className="grid gap-2">
            <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
              Appeal
            </p>
            <h1 id="appeal-title" className="font-display text-4xl tracking-tight">
              Appeal a decision
            </h1>
            <p className="text-sm text-ink-300">
              This form is only for appealing a decision on your own account. To report someone
              else, use the{" "}
              <Link href="/contact" className="underline">
                report form
              </Link>{" "}
              instead.
            </p>
          </div>
          {check.ok ? (
            <>
              <dl className="grid gap-1 rounded-2xl border border-white/10 bg-white/3 p-4 text-sm">
                <dt className="text-ink-400">Decision</dt>
                <dd className="font-medium text-ink-100">
                  {check.title} · {REPORT_REASONS[check.action.rule]} ·{" "}
                  {when.format(check.action.createdAt)}
                </dd>
                <dd className="mt-1 whitespace-pre-line text-ink-300">{check.action.reason}</dd>
              </dl>
              <ul className="grid gap-1.5 text-sm text-ink-300">
                <li>· You can appeal each decision once, within {APPEAL_DAYS} days.</li>
                <li>· Someone who wasn&apos;t part of the original decision reviews it.</li>
                <li>
                  · They can keep the decision, make it lighter, or reverse it. A reversed decision
                  no longer counts as a strike.
                </li>
                <li>· We email you the outcome, usually within a few days.</li>
              </ul>
              <AppealForm id={id} />
            </>
          ) : (
            <p className="rounded-xl border border-white/10 bg-white/3 px-4 py-3 text-sm text-ink-200">
              {check.reason}{" "}
              <Link href="/moderation" className="underline">
                Back to your account status
              </Link>
            </p>
          )}
        </Glass>
      </main>
      <MiniFooter />
    </>
  );
}
