import type { Metadata } from "next";
import Link from "next/link";
import { BadgeArt } from "@/components/profile/badges";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import {
  APPLICATION_LABELS,
  APPLICATION_SLUGS as SLUG_OF,
  FOLLOWER_MINIMUM,
  STAFF_POSITIONS,
  type ApplicationKind,
} from "@/lib/validation/applications";
import type { Badge } from "@/lib/validation/details";
import { applicantView, STAFF_MIN_ACCOUNT_DAYS } from "@/server/applications";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { WithdrawButton } from "./withdraw-button";

export const metadata: Metadata = { title: "Apply" };

const CARDS: {
  kind: ApplicationKind;
  badge: Badge;
  title: string;
  pitch: string;
  either?: [string, string];
  also: string[];
}[] = [
  {
    kind: "verified",
    badge: "verified",
    title: "Verified",
    pitch: "A blue check that tells visitors this page really is you.",
    either: [
      `At least ${FOLLOWER_MINIMUM.toLocaleString("en")} followers on one social media account`,
      "Well known in your field: a developer, artist, musician, streamer, writer or public figure people look up",
    ],
    also: [
      "Your page is live and represents you, not a fan or parody account",
      "Your Refract link is in the bio of an account you list, so we can see it's yours",
      "No bought followers or impersonation",
    ],
  },
  {
    kind: "verifiedorg",
    badge: "verifiedorg",
    title: "Verified organization",
    pitch: "A gold check for the official page of a company, brand or group.",
    either: [
      "Legal documents that show the organization exists, like a business or charity registration extract",
      "Already well known, for example verified as an organization on X or covered by the press",
    ],
    also: [
      "You're allowed to represent the organization",
      "The page is live and is its official page",
    ],
  },
  {
    kind: "staff",
    badge: "moderator",
    title: "Join the team",
    pitch: "Help keep Refract safe and friendly.",
    also: [
      ...Object.values(STAFF_POSITIONS).map((p) => `${p.label}: ${p.about}`),
      "You're 18 or older and can give a few hours a week",
      `Your account is at least ${STAFF_MIN_ACCOUNT_DAYS} days old`,
      "You keep reports and messages confidential",
    ],
  },
];

const STATUS = {
  pending: { label: "In review", className: "border-[#ffc24d]/40 text-[#ffc24d]" },
  approved: { label: "Approved", className: "border-(--accent)/50 text-(--accent)" },
  rejected: { label: "Not approved", className: "border-danger/40 text-danger" },
  withdrawn: { label: "Withdrawn", className: "border-white/15 text-ink-400" },
} as const;

const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export default async function ApplyPage({ searchParams }: PageProps<"/dashboard/apply">) {
  const me = await requireUser();
  const sent = (await searchParams).sent === "1";
  const { applications, eligibility } = await applicantView(me.id);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Social"
        title="Apply"
        description="Get verified, or join the people who run Refract. A real person reads every application, usually within a week."
      />
      {sent ? (
        <p
          role="status"
          className="rounded-2xl border border-(--accent)/40 bg-(--accent)/10 px-4 py-3 text-sm text-ink-100"
        >
          Application sent. We&apos;ll email you when there&apos;s a decision.
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        {CARDS.map((c) => {
          const e = eligibility[c.kind];
          return (
            <Glass
              key={c.kind}
              as="section"
              aria-labelledby={`apply-${c.kind}`}
              className="flex flex-col gap-4 p-5"
            >
              <div className="flex items-center gap-3">
                <BadgeArt badge={c.badge} className="size-10 shrink-0" />
                <div className="min-w-0">
                  <h2 id={`apply-${c.kind}`} className="font-medium">
                    {c.title}
                  </h2>
                  <p className="text-sm text-ink-400">{c.pitch}</p>
                </div>
              </div>
              {c.either ? (
                <div className="grid gap-2 text-sm">
                  <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
                    You need one of
                  </p>
                  <ul className="grid gap-2">
                    {c.either.map((r, i) => (
                      <li key={r} className="grid grid-cols-[auto_1fr] gap-2.5 text-ink-200">
                        <span
                          aria-hidden
                          className="mt-0.5 grid size-5 place-items-center rounded-full border border-white/15 font-mono text-[0.625rem] text-ink-300"
                        >
                          {i === 0 ? "A" : "B"}
                        </span>
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="grid gap-2 text-sm">
                <p className="font-mono text-[0.6875rem] tracking-[0.14em] text-ink-400 uppercase">
                  {c.either ? "And" : "What it takes"}
                </p>
                <ul className="grid gap-1.5 text-ink-300">
                  {c.also.map((r) => (
                    <li key={r} className="grid grid-cols-[auto_1fr] gap-2.5">
                      <span aria-hidden className="mt-2 size-1 rounded-full bg-(--accent)" />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-auto grid gap-2 pt-2">
                {e.open ? (
                  <Link
                    href={`/dashboard/apply/${SLUG_OF[c.kind]}`}
                    className={buttonClass({ size: "sm" }, "w-full")}
                  >
                    {c.kind === "staff" ? "Apply to join" : `Apply for ${c.title}`}
                  </Link>
                ) : (
                  <p className="rounded-xl border border-white/8 bg-white/3 px-3 py-2 text-sm text-ink-300">
                    {e.reason}
                  </p>
                )}
              </div>
            </Glass>
          );
        })}
      </div>

      <Glass as="section" aria-labelledby="my-applications" className="p-4 sm:p-5">
        <h2 id="my-applications" className="font-medium">
          Your applications
        </h2>
        {applications.length === 0 ? (
          <p className="mt-1 text-sm text-ink-400">
            Nothing yet. We email you when there&apos;s a decision.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {applications.map((a) => {
              const s = STATUS[a.status];
              return (
                <li
                  key={a.id}
                  className="grid gap-2 rounded-2xl border border-white/8 bg-white/[0.03] p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium text-ink-100">
                      {a.kind === "staff" && a.position
                        ? `${STAFF_POSITIONS[a.position].label} application`
                        : APPLICATION_LABELS[a.kind]}
                    </span>
                    {a.slug ? (
                      <span className="font-mono text-xs text-ink-400">/{a.slug}</span>
                    ) : null}
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-[0.6875rem] tracking-wide uppercase",
                        s.className,
                      )}
                    >
                      {s.label}
                    </span>
                    <span className="ml-auto text-xs text-ink-400">
                      Sent {day.format(a.createdAt)}
                      {a.decidedAt && a.status !== "pending"
                        ? ` · ${a.status === "withdrawn" ? "withdrawn" : "decided"} ${day.format(a.decidedAt)}`
                        : ""}
                    </span>
                  </div>
                  {a.decision ? (
                    <p className="text-sm whitespace-pre-line text-ink-300">
                      <span className="text-ink-400">From the team: </span>
                      {a.decision}
                    </p>
                  ) : null}
                  {a.status === "pending" ? <WithdrawButton id={a.id} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </Glass>
    </div>
  );
}
