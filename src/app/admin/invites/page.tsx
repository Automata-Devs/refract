import type { Metadata } from "next";
import { env } from "@/lib/env";
import { inviteStatus, listInvites } from "@/server/invites";
import { requireAdmin } from "@/server/session";
import { revokeInviteCode } from "../actions";
import { CreateInvitesForm } from "../beta-forms";
import { ConfirmAction } from "../forms";
import { ago, dateOnly, Empty, num, PageHeader, Pill, Rows } from "../ui";
import { Glass } from "@/components/ui/glass";

export const metadata: Metadata = { title: "Invites" };

const STATUS = {
  active: { tone: "good", label: "Active" },
  used: { tone: "neutral", label: "Used up" },
  expired: { tone: "warn", label: "Expired" },
  revoked: { tone: "bad", label: "Revoked" },
} as const;

export default async function InvitesPage() {
  await requireAdmin();
  const rows = await listInvites(200);
  return (
    <>
      <PageHeader
        title="Invites"
        description="Codes that let people create an account during the closed beta. Share the link; it fills the code in."
      />
      <Glass as="section" aria-labelledby="new-invites" className="grid gap-4 p-5">
        <h2 id="new-invites" className="font-medium">
          New invite codes
        </h2>
        <CreateInvitesForm origin={env().NEXT_PUBLIC_APP_URL} />
      </Glass>
      {rows.length === 0 ? (
        <Empty>No invite codes yet.</Empty>
      ) : (
        <Rows label="Invite codes">
          {rows.map((i) => {
            const status = STATUS[inviteStatus(i)];
            return (
              <li
                key={i.code}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm"
              >
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-mono text-ink-100">{i.code}</p>
                  <p className="truncate text-xs text-ink-400">
                    {i.note ? `${i.note} · ` : ""}
                    {i.creator ? `by @${i.creator} · ` : ""}
                    {ago(i.createdAt)}
                    {i.expiresAt ? ` · expires ${dateOnly.format(i.expiresAt)}` : ""}
                  </p>
                </div>
                <span className="font-mono text-xs text-ink-300 tabular-nums">
                  {num.format(i.uses)} / {num.format(i.maxUses)} used
                </span>
                <Pill tone={status.tone}>{status.label}</Pill>
                {i.revokedAt ? null : (
                  <ConfirmAction
                    label="Revoke"
                    title={`Revoke ${i.code}?`}
                    description="Nobody else can sign up with it. Accounts already made with it stay."
                    action={revokeInviteCode}
                    payload={{ code: i.code }}
                    variant="ghost"
                    danger
                  />
                )}
              </li>
            );
          })}
        </Rows>
      )}
    </>
  );
}
