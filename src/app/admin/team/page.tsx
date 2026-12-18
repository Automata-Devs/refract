import type { Metadata } from "next";
import Link from "next/link";
import { Glass } from "@/components/ui/glass";
import { roleLabel } from "@/lib/roles";
import { teamStats } from "@/server/appeals";
import { requireModerator } from "@/server/session";
import { num, PageHeader } from "../ui";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  await requireModerator();
  const team = await teamStats(30);
  return (
    <>
      <PageHeader
        title="Team"
        description="Who's on the staff team and what they've handled in the last 30 days. Overturned counts decisions later found to be wrong."
      />
      <Glass className="overflow-x-auto p-0">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Staff activity, last 30 days</caption>
          <thead className="text-xs text-ink-400">
            <tr className="border-b border-white/10">
              <th scope="col" className="px-4 py-3 font-medium">
                Member
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Role
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Reports
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Appeals
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Reviews
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Overturned
              </th>
            </tr>
          </thead>
          <tbody>
            {team.map((t) => (
              <tr key={t.id} className="border-b border-white/[0.06] last:border-0">
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${t.id}`} className="font-mono text-ink-100 underline">
                    @{t.username ?? "unknown"}
                  </Link>
                </td>
                <td className="px-4 py-3 text-ink-300">{roleLabel(t.role)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num.format(t.decisions)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num.format(t.appeals)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num.format(t.reviews)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{num.format(t.overturned)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Glass>
    </>
  );
}
