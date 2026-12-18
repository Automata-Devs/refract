import { siDiscord, siGithub } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { cardDataSchema } from "@/lib/cards";
import { cn } from "@/lib/cn";

const fmt = (n: number | null | undefined) =>
  n == null ? null : new Intl.NumberFormat("en", { notation: "compact" }).format(n);

/** A GitHub repository or Discord server, from data the server fetched. No third-party requests. */
export function InfoCard({ id, data, preview }: { id: string; data: unknown; preview: boolean }) {
  const parsed = cardDataSchema.safeParse(data);
  if (!parsed.success) return null;
  const { info, gone } = parsed.data;
  const github = info.provider === "github";
  const stats: { label: string; value: string | null; dot?: boolean }[] = github
    ? [
        { label: "stars", value: fmt(info.stars) },
        { label: "forks", value: fmt(info.forks) },
        { label: "", value: info.language || null },
      ]
    : [
        { label: "online", value: fmt(info.online), dot: true },
        { label: "members", value: fmt(info.members) },
      ];
  const note = gone
    ? github
      ? "No longer available"
      : "Invite expired"
    : github && info.archived
      ? "Archived"
      : null;

  const body = (
    <>
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-(--radius-control)",
          github ? "bg-(--p-item-hover)" : "bg-[#5865f2] text-white",
        )}
      >
        <BrandIcon icon={github ? siGithub : siDiscord} className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{info.name}</span>
          {!github && info.verified ? (
            <span className="shrink-0 rounded-full bg-(--accent) px-1.5 py-px text-[0.625rem] font-semibold text-(--on-accent)">
              Verified
            </span>
          ) : null}
          {note ? (
            <span className="shrink-0 rounded-full border border-(--p-border) px-1.5 py-px text-[0.625rem] text-(--p-faint)">
              {note}
            </span>
          ) : null}
        </span>
        {info.description ? (
          <span className="mt-0.5 line-clamp-2 text-[0.8125em] text-(--p-muted)">
            {info.description}
          </span>
        ) : null}
        <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[0.6875rem] text-(--p-faint)">
          {stats
            .filter((s) => s.value)
            .map((s) => (
              <span key={s.label || s.value} className="inline-flex items-center gap-1">
                {s.dot ? <span className="size-1.5 rounded-full bg-[#3ba55d]" aria-hidden /> : null}
                {s.value}
                {s.label ? ` ${s.label}` : ""}
              </span>
            ))}
        </span>
      </span>
      {!github && !gone ? (
        <span className="shrink-0 rounded-(--radius-control) bg-[#248046] px-3 py-1.5 text-xs font-semibold text-white">
          Join
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    "flex items-center gap-3 rounded-(--p-radius) border border-(--p-border) bg-(--p-item) p-3.5 transition-[background-color,transform] duration-200",
    gone && "opacity-60",
  );
  return preview || gone ? (
    <div className={cls}>{body}</div>
  ) : (
    <a
      href={`/go/${id}`}
      rel="nofollow ugc"
      className={cn(cls, "hover:-translate-y-0.5 hover:bg-(--p-item-hover)")}
      aria-label={`${info.name} on ${github ? "GitHub" : "Discord"}`}
    >
      {body}
    </a>
  );
}
