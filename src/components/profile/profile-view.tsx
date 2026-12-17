import { ArrowUpRight } from "lucide-react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";
import { EmbedBlock } from "./embed-block";
import { SocialRow } from "./social-row";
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
  avatarKey: string | null;
  blocks: ProfileViewBlock[];
};

export function hostOf(url: string | null) {
  if (!url) return "";
  if (url.startsWith("mailto:")) return "email";
  if (url.startsWith("tel:")) return "phone";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const buttonStyles: Record<Theme["button"], string> = {
  glass: "border border-(--p-border) bg-(--p-item) hover:bg-(--p-item-hover) backdrop-blur-md",
  solid:
    "border border-[color-mix(in_oklab,var(--accent)_35%,transparent)] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] hover:bg-[color-mix(in_oklab,var(--accent)_24%,transparent)]",
  outline:
    "border-[1.5px] border-[color-mix(in_oklab,var(--p-text)_30%,transparent)] hover:border-(--accent)",
  minimal: "rounded-none border-b border-(--p-border) px-1 hover:border-(--accent)",
};

/**
 * A profile's card: avatar, name, bio and blocks, styled entirely by theme variables.
 * Has no client JS. `preview` renders links as inert so the dashboard never records clicks.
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
  const { theme } = data;
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  return (
    <div
      style={themeVars(theme)}
      className={cn(
        "mx-auto w-full max-w-[34rem] font-(family-name:--p-font) text-(--p-text)",
        theme.motion && !preview && "animate-rise",
        className,
      )}
    >
      <Glass prism={theme.mode === "dark"} className="px-5 pt-8 pb-6 sm:px-8">
        <div className="flex flex-col items-center text-center">
          <div className="size-24 rounded-full bg-[conic-gradient(from_200deg,var(--accent),#7cc4ff,#ff8a6b,var(--accent))] p-[2px]">
            {data.avatarKey ? (
              // Avatars are pre-sized 400×400 WebP served from our own origin.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/${data.avatarKey}`}
                alt=""
                width={96}
                height={96}
                className="size-full rounded-full bg-ink-900 object-cover"
              />
            ) : (
              <div
                className="grid size-full place-items-center rounded-full bg-ink-900 font-display text-4xl text-ink-100"
                aria-hidden
              >
                {initial}
              </div>
            )}
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-balance break-words">
            {data.displayName}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-(--p-faint)">@{data.slug}</p>
          {data.bio ? (
            <p className="mt-4 max-w-sm text-[0.9375rem] leading-relaxed break-words whitespace-pre-line text-(--p-muted)">
              {data.bio}
            </p>
          ) : null}
          <SocialRow socials={data.blocks.filter((b) => b.type === "social")} preview={preview} />
        </div>

        <ul className="mt-8 grid gap-2.5" aria-label="Links">
          {data.blocks.map((b) => {
            if (b.type === "header") {
              return (
                <li
                  key={b.id}
                  className="pt-4 pb-0.5 text-center font-mono text-[0.6875rem] tracking-[0.18em] text-(--p-faint) uppercase"
                >
                  {b.title}
                </li>
              );
            }
            if (b.type === "embed") {
              return (
                <li key={b.id}>
                  <EmbedBlock url={b.url ?? ""} title={b.title} preview={preview} />
                </li>
              );
            }
            if (b.type !== "link") return null;
            const inner = (
              <>
                <span className="min-w-0 flex-1">
                  {b.featured ? (
                    <span className="block text-[0.625rem] font-semibold tracking-wider uppercase opacity-70">
                      Featured
                    </span>
                  ) : null}
                  <span className="block truncate font-medium">{b.title}</span>
                  {!b.featured ? (
                    <span className="block truncate font-mono text-[0.6875rem] text-(--p-faint)">
                      {hostOf(b.url)}
                    </span>
                  ) : null}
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
                ? "bg-(--accent) py-4 text-(--on-accent) shadow-[0_10px_30px_-12px_var(--accent)]"
                : buttonStyles[theme.button],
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
        {data.blocks.every((b) => b.type === "social") ? (
          <p className="mt-2 text-center text-sm text-(--p-faint)">Nothing here yet.</p>
        ) : null}
      </Glass>
    </div>
  );
}
