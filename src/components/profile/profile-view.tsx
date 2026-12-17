import { ArrowUpRight } from "lucide-react";
import type { CSSProperties } from "react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import type { Theme } from "@/lib/validation/theme";

export type ProfileViewBlock = {
  id: string;
  type: string;
  title: string;
  url: string | null;
  featured: boolean;
};
export type ProfileViewData = {
  slug: string;
  displayName: string;
  bio: string;
  theme: Theme;
  blocks: ProfileViewBlock[];
};

function hostOf(url: string | null) {
  if (!url) return "";
  if (url.startsWith("mailto:")) return "email";
  if (url.startsWith("tel:")) return "phone";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * The public page body. Server component with no client JS. `preview` renders links as inert
 * so the dashboard preview never records clicks or navigates away.
 */
export function ProfileView({
  data,
  preview = false,
  className,
}: {
  data: ProfileViewData;
  preview?: boolean;
  className?: string;
}) {
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  return (
    <div
      style={{ "--accent": data.theme.accent } as CSSProperties}
      className={cn("mx-auto w-full max-w-[34rem]", className)}
    >
      <Glass prism className="px-5 pt-8 pb-6 sm:px-8">
        <div className="flex flex-col items-center text-center">
          <div className="size-24 rounded-full bg-[conic-gradient(from_200deg,var(--accent),#7cc4ff,#ff8a6b,var(--accent))] p-[2px]">
            <div
              className="grid size-full place-items-center rounded-full bg-ink-900 font-display text-4xl text-ink-100"
              aria-hidden
            >
              {initial}
            </div>
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-balance break-words">
            {data.displayName}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-ink-400">@{data.slug}</p>
          {data.bio ? (
            <p className="mt-4 max-w-sm text-[0.9375rem] leading-relaxed break-words whitespace-pre-line text-ink-300">
              {data.bio}
            </p>
          ) : null}
        </div>

        <ul className="mt-8 grid gap-2.5" aria-label="Links">
          {data.blocks.map((b) => {
            if (b.type === "header") {
              return (
                <li
                  key={b.id}
                  className="pt-3 font-mono text-xs tracking-wider text-ink-400 uppercase"
                >
                  {b.title}
                </li>
              );
            }
            if (b.type !== "link") return null;
            const inner = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{b.title}</span>
                  <span
                    className={cn(
                      "block truncate font-mono text-[0.6875rem]",
                      b.featured ? "opacity-70" : "text-ink-500",
                    )}
                  >
                    {hostOf(b.url)}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden
                />
              </>
            );
            const cls = cn(
              "group flex items-center gap-3 rounded-(--radius-control) px-4 py-3.5 transition-[transform,background-color,border-color] duration-200 ease-(--ease-spring)",
              b.featured
                ? "bg-(--accent) text-ink-950"
                : "border border-white/[0.08] bg-white/[0.04] text-ink-100 hover:border-white/15 hover:bg-white/[0.07]",
              !preview && "active:scale-[0.985]",
            );
            return (
              <li key={b.id}>
                {preview ? (
                  <div className={cls}>{inner}</div>
                ) : (
                  <a href={`/go/${b.id}`} className={cls} rel="nofollow ugc">
                    {inner}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        {data.blocks.length === 0 ? (
          <p className="mt-2 text-center text-sm text-ink-500">Nothing here yet.</p>
        ) : null}
      </Glass>
    </div>
  );
}
