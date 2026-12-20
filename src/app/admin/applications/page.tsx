import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeArt } from "@/components/profile/badges";
import { Glass } from "@/components/ui/glass";
import { roleLabel } from "@/lib/roles";
import {
  APPLICATION_LABELS,
  APPLICATION_KINDS,
  ORG_TYPES,
  STAFF_POSITIONS,
  VERIFIED_CATEGORIES,
  type ApplicationKind,
} from "@/lib/validation/applications";
import { readBadges } from "@/lib/validation/details";
import { listApplications } from "@/server/applications";
import { requireAdmin } from "@/server/session";
import { ApplicationDecision } from "../forms";
import { ago, Empty, PageHeader, Pill } from "../ui";

export const metadata: Metadata = { title: "Applications" };

type App = Awaited<ReturnType<typeof listApplications>>[number];
type Answers = Record<string, unknown>;

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function Ext({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="break-all text-ink-100 underline decoration-white/30 underline-offset-2 hover:decoration-white"
    >
      {href.replace(/^https?:\/\/(www\.)?/, "")}
    </a>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="grid gap-0.5 sm:grid-cols-[11rem_1fr] sm:gap-3">
      <dt className="text-ink-400">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line text-ink-200">{children}</dd>
    </div>
  );
}

const links = (v: unknown) =>
  Array.isArray(v) && v.length ? (
    <ul className="grid gap-0.5">
      {v.map((u) => (
        <li key={String(u)}>
          <Ext href={String(u)} />
        </li>
      ))}
    </ul>
  ) : null;

const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

function AnswerList({ a }: { a: App }) {
  const x = a.answers as Answers;
  if (a.kind === "verified")
    return (
      <>
        <Item label="Category">
          {VERIFIED_CATEGORIES[x.category as keyof typeof VERIFIED_CATEGORIES]}
        </Item>
        <Item label="Applying on">
          {x.basis === "followers"
            ? `Followers: ${Number(x.followers ?? 0).toLocaleString("en")} on their biggest account`
            : "Being well known"}
        </Item>
        <Item label="Accounts">{links(x.accounts)}</Item>
        <Item label="Link in bio">{x.linkInBio ? "Says their Refract link is in a bio" : ""}</Item>
        <Item label="Known for">{str(x.notability)}</Item>
        <Item label="Proof">{links(x.press)}</Item>
        <Item label="Notes">{str(x.notes)}</Item>
      </>
    );
  if (a.kind === "verifiedorg")
    return (
      <>
        <Item label="Organization">
          {str(x.orgName)} · {ORG_TYPES[x.orgType as keyof typeof ORG_TYPES]} · {str(x.country)}
        </Item>
        <Item label="Website">{x.website ? <Ext href={str(x.website)} /> : null}</Item>
        <Item label="Registration no.">{str(x.registration)}</Item>
        <Item label="Their role">{str(x.role)}</Item>
        <Item label="Work email">{str(x.workEmail)}</Item>
        <Item label="Applying with">
          {x.basis === "documents" ? "Legal documents" : "Being well known"}
        </Item>
        <Item label="Documents">
          {a.files.length ? (
            <ul className="grid gap-1">
              {a.files.map((f) => (
                <li key={f.key}>
                  <a
                    href={`/admin/applications/file/${f.key}`}
                    className="inline-flex items-center gap-1.5 text-ink-100 underline decoration-white/30 underline-offset-2 hover:decoration-white"
                  >
                    <Download className="size-3.5" aria-hidden />
                    {f.name}
                    <span className="font-mono text-xs text-ink-400">
                      {(f.size / 2 ** 20).toFixed(1)} MB
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : x.basis === "documents" ? (
            <span className="text-ink-400">Deleted after the decision</span>
          ) : null}
        </Item>
        <Item label="Known for">{str(x.notability)}</Item>
        <Item label="Proof">{links(x.press)}</Item>
        <Item label="Authority">{x.authority ? "Says they may represent it" : ""}</Item>
        <Item label="Notes">{str(x.notes)}</Item>
      </>
    );
  const position = STAFF_POSITIONS[(a.position ?? "support") as keyof typeof STAFF_POSITIONS];
  return (
    <>
      <Item label="Time zone">{str(x.timezone)}</Item>
      <Item label="Hours a week">{str(x.hours)}</Item>
      <Item label="Languages">{str(x.languages)}</Item>
      <Item label="Discord">{str(x.discord)}</Item>
      <Item label="Experience">{str(x.experience)}</Item>
      <Item label="Why">{str(x.why)}</Item>
      <Item label="Scenario">
        <span className="block text-ink-400 italic">{position.scenario}</span>
        <span className="mt-1 block">{str(x.scenario)}</span>
      </Item>
      <Item label="Confirmed">18 or older · will keep things confidential</Item>
    </>
  );
}

function grants(a: App) {
  if (a.kind === "staff") return `${STAFF_POSITIONS[a.position ?? "support"].label} role`;
  return `${APPLICATION_LABELS[a.kind]} badge`;
}

function Card({ a }: { a: App }) {
  const hasBadge = a.kind !== "staff" && readBadges(a.badges).includes(a.kind);
  return (
    <Glass
      as="article"
      className="grid gap-4 p-5"
      aria-label={`${APPLICATION_LABELS[a.kind]} application from @${a.username}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <BadgeArt badge={a.kind === "staff" ? "moderator" : a.kind} className="size-6" />
        <span className="font-medium text-ink-100">
          {a.kind === "staff"
            ? `${STAFF_POSITIONS[a.position ?? "support"].label} application`
            : APPLICATION_LABELS[a.kind]}
        </span>
        <Link href={`/admin/users/${a.userId}`} className="font-mono text-ink-200 underline">
          @{a.username}
        </Link>
        {roleLabel(a.role) ? <Pill tone="accent">{roleLabel(a.role)}</Pill> : null}
        {a.slug ? (
          <Link href={`/${a.slug}`} target="_blank" className="font-mono text-ink-300 underline">
            /{a.slug}
          </Link>
        ) : a.kind !== "staff" ? (
          <Pill tone="bad">Page deleted</Pill>
        ) : null}
        {hasBadge ? <Pill tone="accent">Already has it</Pill> : null}
        <span className="ml-auto text-xs text-ink-400">
          Sent {ago(a.createdAt)} · account from {date.format(a.joinedAt)}
        </span>
      </div>
      <dl className="grid gap-2.5 text-sm">
        <AnswerList a={a} />
      </dl>
      {a.status === "pending" ? (
        <div className="border-t border-white/10 pt-4">
          <ApplicationDecision id={a.id} grants={grants(a)} />
        </div>
      ) : (
        <div className="grid gap-1 border-t border-white/10 pt-3 text-sm">
          <p className="text-ink-300">
            <Pill tone={a.status === "approved" ? "accent" : "bad"}>
              {a.status === "approved" ? "Approved" : "Rejected"}
            </Pill>{" "}
            {a.decider ? `by @${a.decider}` : ""}
            {a.decidedAt ? ` · ${date.format(a.decidedAt)}` : ""}
          </p>
          {a.decision ? <p className="whitespace-pre-line text-ink-200">{a.decision}</p> : null}
        </div>
      )}
    </Glass>
  );
}

export default async function ApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  await requireAdmin();
  const sp = await searchParams;
  const view = sp.view === "decided" ? "decided" : "pending";
  const kind = APPLICATION_KINDS.includes(sp.kind as ApplicationKind)
    ? (sp.kind as ApplicationKind)
    : undefined;
  const rows = await listApplications(view, kind);
  const href = (v: string, k?: string) => {
    const q = new URLSearchParams();
    if (v === "decided") q.set("view", v);
    if (k) q.set("kind", k);
    return `/admin/applications${q.size ? `?${q}` : ""}`;
  };
  const tab = (current: boolean, to: string, label: string) => (
    <Link
      key={to}
      href={to}
      aria-current={current ? "page" : undefined}
      className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
    >
      {label}
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Applications"
        description="Verification and staff applications. Approving gives the badge or role straight away; the applicant is emailed either way. Documents are deleted 30 days after a decision."
      >
        <nav aria-label="Status" className="flex gap-1">
          {tab(view === "pending", href("pending", kind), "Waiting")}
          {tab(view === "decided", href("decided", kind), "Decided")}
        </nav>
      </PageHeader>
      <nav aria-label="Type" className="flex flex-wrap gap-1">
        {tab(!kind, href(view), "All")}
        {APPLICATION_KINDS.map((k) => tab(kind === k, href(view, k), APPLICATION_LABELS[k]))}
      </nav>
      {rows.length === 0 ? (
        <Empty>{view === "pending" ? "No applications waiting." : "Nothing decided yet."}</Empty>
      ) : (
        rows.map((a) => <Card key={a.id} a={a} />)
      )}
    </>
  );
}
