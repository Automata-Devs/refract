import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { modAction } from "@/db/schema";
import { actionTitle } from "@/lib/moderation";
import { REPORT_REASONS } from "@/lib/validation/report";
import { dateTime } from "./ui";

type Action = typeof modAction.$inferSelect;

/** One account action as staff see it: who, what, why, and the evidence. Links are never clickable. */
export function ActionSummary({
  a,
  username,
  by,
}: {
  a: Action;
  username: string | null;
  by: string | null;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge className={a.kind === "ban" ? "text-danger" : undefined}>{actionTitle(a)}</Badge>
        {a.rule ? <Badge>{REPORT_REASONS[a.rule]}</Badge> : null}
        {a.source === "auto" ? <Badge className="text-(--accent)">Auto-mod</Badge> : null}
        {a.reversedAt ? <Badge>Reversed</Badge> : null}
        <Link href={`/admin/users/${a.userId}`} className="font-mono text-ink-200 underline">
          @{username ?? "deleted"}
        </Link>
        <span className="text-ink-400">
          {a.source === "auto" ? "by auto-mod" : by ? `by @${by}` : ""} ·{" "}
          {dateTime.format(a.createdAt)} UTC
        </span>
      </div>
      <p className="text-sm whitespace-pre-line text-ink-100">{a.reason}</p>
      {a.evidence.length ? (
        <ul className="grid gap-1.5 text-sm" aria-label="Evidence">
          {a.evidence.map((e, i) => (
            <li key={i} className="rounded-xl border border-white/10 bg-white/4 px-3 py-2">
              <span className="text-xs text-ink-400">{e.label}</span>
              {e.text ? (
                <p className="break-words whitespace-pre-line text-ink-100">{e.text}</p>
              ) : null}
              {e.url ? <code className="block text-xs break-all text-ink-300">{e.url}</code> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
