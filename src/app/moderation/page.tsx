import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { MiniFooter } from "@/components/site/mini-footer";
import { Scene } from "@/components/scene";
import { Glass } from "@/components/ui/glass";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ACCOUNT_ACTIONS, LADDER, RULE_TEXT, suggestedAction } from "@/lib/moderation";
import { REPORT_REASONS } from "@/lib/validation/report";
import { APPEAL_DAYS } from "@/lib/moderation";
import { bannedNow } from "@/server/bans";
import { history, strikeCount, syncBan, type ActionView } from "@/server/enforcement";
import { getSession } from "@/server/session";
import { SignOutButton } from "../dashboard/sign-out-button";
import { AcknowledgeForm } from "./acknowledge-form";

export const metadata: Metadata = { title: "Account status", robots: { index: false } };

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});
const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

/** "2 days and 4 hours", for a ban's remaining time. */
function remaining(until: Date) {
  const mins = Math.max(1, Math.round((until.getTime() - Date.now()) / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const parts = [
    d ? `${d} ${d === 1 ? "day" : "days"}` : "",
    h ? `${h} ${h === 1 ? "hour" : "hours"}` : "",
    !d && !h ? `${m} ${m === 1 ? "minute" : "minutes"}` : "",
  ].filter(Boolean);
  return parts.join(" and ");
}

const APPEAL_LABEL: Record<string, string> = {
  pending: "Appeal waiting for review",
  upheld: "Appeal reviewed: decision stays",
  reduced: "Appeal partly accepted",
  overturned: "Appeal accepted",
};

function canAppeal(a: ActionView) {
  return (
    !a.appeal && !a.reversedAt && Date.now() - a.createdAt.getTime() < APPEAL_DAYS * 86_400_000
  );
}

function AppealLine({ a }: { a: ActionView }) {
  if (a.appeal)
    return (
      <div className="grid gap-1 rounded-xl border border-white/10 bg-white/3 px-4 py-3 text-sm">
        <p className="font-medium text-ink-100">{APPEAL_LABEL[a.appeal.status]}</p>
        {a.appeal.decision ? (
          <p className="whitespace-pre-line text-ink-300">{a.appeal.decision}</p>
        ) : (
          <p className="text-ink-400">We&apos;ll email you when someone has looked at it.</p>
        )}
      </div>
    );
  if (!canAppeal(a)) return null;
  return (
    <p className="text-sm text-ink-300">
      Think we got it wrong?{" "}
      <Link
        href={`/moderation/appeal/${a.id}`}
        className="font-medium text-ink-100 underline underline-offset-2"
      >
        Appeal this decision
      </Link>{" "}
      within {APPEAL_DAYS} days. Someone who wasn&apos;t involved will look at it.
    </p>
  );
}

function Notice({ a, strikes }: { a: ActionView; strikes: number }) {
  const next = suggestedAction(a.rule, strikes);
  return (
    <Glass prism as="section" aria-labelledby="notice-title" className="grid gap-6 p-6 sm:p-8">
      <div className="grid gap-2">
        <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
          Account moderation
        </p>
        <h1 id="notice-title" className="font-display text-4xl tracking-tight sm:text-5xl">
          {a.title}
        </h1>
        <p className="text-sm text-ink-300">
          {a.source === "auto" ? "Found by auto-moderation" : "Reviewed by the Refract team"} on{" "}
          {when.format(a.createdAt)} UTC.
        </p>
      </div>

      {a.inForce ? (
        <div className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-ink-100">
          {a.endsAt ? (
            <>
              Your account will be reactivated on <strong>{when.format(a.endsAt)} UTC</strong>, in{" "}
              {remaining(a.endsAt)}.
            </>
          ) : (
            <>This ban is permanent.</>
          )}{" "}
          Until then your pages are hidden and you can&apos;t edit them or send messages.
        </div>
      ) : null}

      {a.kind === "mute" && a.endsAt && !a.reversedAt && a.endsAt > new Date() ? (
        <div className="rounded-2xl border border-[#ffc24d]/40 bg-[#ffc24d]/10 px-4 py-3 text-sm text-ink-100">
          You can&apos;t send messages until <strong>{when.format(a.endsAt)} UTC</strong>, in{" "}
          {remaining(a.endsAt)}. Your pages stay up and you can still edit them.
        </div>
      ) : null}

      <dl className="grid gap-4 text-sm">
        <div className="grid gap-1">
          <dt className="text-ink-400">Rule</dt>
          <dd>
            <span className="font-medium text-ink-100">{REPORT_REASONS[a.rule]}.</span>{" "}
            <span className="text-ink-300">{RULE_TEXT[a.rule]}</span>
          </dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-ink-400">Why</dt>
          <dd className="whitespace-pre-line text-ink-100">{a.reason}</dd>
        </div>
        {a.evidence.length ? (
          <div className="grid gap-2">
            <dt className="text-ink-400">What it was about</dt>
            {a.evidence.map((e, i) => (
              <dd key={i} className="grid gap-1">
                <span className="text-xs text-ink-400">{e.label}</span>
                {e.text ? (
                  <blockquote className="rounded-xl border border-white/10 bg-white/4 px-3 py-2 break-words whitespace-pre-line text-ink-100">
                    {e.text}
                  </blockquote>
                ) : null}
                {/* Shown as text, never as a link: it may be the dangerous one. */}
                {e.url ? (
                  <code className="font-mono text-xs break-all text-ink-300">{e.url}</code>
                ) : null}
              </dd>
            ))}
          </div>
        ) : null}
      </dl>

      <p className="text-sm text-ink-300">
        You have {strikes} {strikes === 1 ? "strike" : "strikes"} in the last 12 months.{" "}
        {a.kind !== "note" && next !== "ban_perm"
          ? `If it happens again, the usual next step is: ${ACCOUNT_ACTIONS[next].label.toLowerCase()}.`
          : null}{" "}
        <Link href="/rules" className="underline underline-offset-2">
          How strikes work
        </Link>
      </p>

      <AppealLine a={a} />

      {!a.inForce ? (
        <AcknowledgeForm
          id={a.id}
          label={a.kind === "ban" ? "Reactivate my account" : "I understand"}
        />
      ) : null}
    </Glass>
  );
}

function StatusChip({ a }: { a: ActionView }) {
  const [label, tone] = a.reversedAt
    ? ["Reversed", "text-ink-300 border-white/15"]
    : a.inForce
      ? ["In force", "text-danger border-danger/40"]
      : a.kind === "note"
        ? ["No strike", "text-ink-300 border-white/15"]
        : ["Strike", "text-[#ffc24d] border-[#ffc24d]/40"];
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 font-mono text-[0.6875rem] tracking-wide uppercase",
        tone,
      )}
    >
      {label}
    </span>
  );
}

export default async function ModerationPage({ searchParams }: PageProps<"/moderation">) {
  const appealed = (await searchParams).appealed === "1";
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fmoderation");
  const u = session.user;
  if (u.banned && !bannedNow(u)) await syncBan(u.id);
  const [all, strikes] = await Promise.all([history(u.id), strikeCount(u.id)]);
  const open = all
    .filter((a) => !a.reversedAt && (!a.acknowledgedAt || a.inForce))
    // A ban in force first, then the oldest unread.
    .sort(
      (x, y) =>
        Number(y.inForce) - Number(x.inForce) || x.createdAt.getTime() - y.createdAt.getTime(),
    );
  const current = open[0];
  // Banned before account actions existed: there's only the reason on the account.
  const legacy = !current && bannedNow(u);

  return (
    <>
      <Scene />
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 pt-6">
        <Logo />
        <SignOutButton />
      </header>
      <main className="mx-auto grid w-full max-w-3xl flex-1 gap-6 px-5 py-10">
        {appealed ? (
          <p
            role="status"
            className="rounded-2xl border border-(--accent)/40 bg-(--accent)/10 px-4 py-3 text-sm text-ink-100"
          >
            Appeal sent. We&apos;ll email you when someone has looked at it.
          </p>
        ) : null}
        {current ? (
          <Notice a={current} strikes={strikes} />
        ) : legacy ? (
          <Glass prism as="section" className="grid gap-3 p-6 sm:p-8">
            <h1 className="font-display text-4xl tracking-tight">Account suspended</h1>
            <p className="text-sm whitespace-pre-line text-ink-200">
              {u.banReason || "Your account was suspended by the Refract team."}
            </p>
            <p className="text-sm text-ink-300">
              To appeal, use the{" "}
              <Link href="/contact" className="underline">
                contact form
              </Link>
              .
            </p>
          </Glass>
        ) : (
          <Glass prism as="section" className="grid gap-3 p-6 sm:p-8">
            <h1 className="font-display text-4xl tracking-tight">Account status</h1>
            <p className="text-ink-200">
              {strikes === 0
                ? "Your account is in good standing. No strikes in the last 12 months."
                : `Your account is active, with ${strikes} ${strikes === 1 ? "strike" : "strikes"} in the last 12 months.`}
            </p>
            <Link href="/dashboard" className={buttonClass({ size: "sm" }, "justify-self-start")}>
              Back to your dashboard
            </Link>
          </Glass>
        )}

        {open.length > 1 ? (
          <p className="text-center text-sm text-ink-300">
            {open.length - 1} more {open.length - 1 === 1 ? "notice" : "notices"} after this one.
          </p>
        ) : null}

        <Glass as="section" aria-labelledby="history" className="grid gap-4 p-5 sm:p-6">
          <div>
            <h2 id="history" className="font-medium">
              Moderation history
            </h2>
            <p className="text-sm text-ink-400">
              Everything decided about your account. Strikes count for 12 months. The ladder is{" "}
              {LADDER.map((l) => ACCOUNT_ACTIONS[l].label.toLowerCase()).join(", then ")}.
            </p>
          </div>
          {all.length === 0 ? (
            <p className="text-sm text-ink-300">Nothing here. Keep it up.</p>
          ) : (
            <ul className="grid gap-2">
              {all.map((a) => (
                <li
                  key={a.id}
                  className="grid gap-1.5 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium text-ink-100">{a.title}</span>
                    <span className="text-ink-300">{REPORT_REASONS[a.rule]}</span>
                    <StatusChip a={a} />
                    <span className="ml-auto text-xs text-ink-400">{day.format(a.createdAt)}</span>
                  </div>
                  <p className="line-clamp-2 text-ink-300">{a.reason}</p>
                  {a.appeal ? (
                    <p className="text-xs text-ink-400">{APPEAL_LABEL[a.appeal.status]}</p>
                  ) : canAppeal(a) && a.id !== current?.id ? (
                    <Link
                      href={`/moderation/appeal/${a.id}`}
                      className="justify-self-start text-xs text-ink-200 underline"
                    >
                      Appeal
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Glass>
      </main>
      <MiniFooter />
    </>
  );
}
