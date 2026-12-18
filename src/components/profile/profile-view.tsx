import { ArrowUpRight, Eye, Lock, MapPin } from "lucide-react";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";
import type { Badge, ProfileExtras } from "@/lib/validation/details";
import type { Theme } from "@/lib/validation/theme";
import { CONTENT_TYPES } from "@/lib/validation/blocks";
import { ContentBlock } from "./content-block";
import { Badges } from "./badges";
import { EmbedBlock } from "./embed-block";
import { LivePresence } from "./presence";
import { MusicPlayer } from "./music-player";
import { SocialRow } from "./social-row";

export type ProfileViewBlock = {
  id: string;
  type: string;
  title: string;
  url: string | null;
  featured: boolean;
  data?: unknown;
};
export type ProfileViewData = {
  /** Absent in contexts without a saved profile id; disables live presence. */
  id?: string;
  slug: string;
  displayName: string;
  bio: string;
  theme: Theme;
  avatarKey: string | null;
  blocks: ProfileViewBlock[];
  extras?: ProfileExtras;
  badges?: Badge[];
  viewCount?: number;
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
  minimal: "rounded-none! border-b border-(--p-border) px-1 hover:border-(--accent)",
};

const buttonShadows: Record<Theme["style"]["buttonShadow"], string> = {
  none: "",
  soft: "shadow-[0_10px_28px_-14px_rgb(0_0_0/0.6)]",
  glow: "shadow-[0_0_26px_-8px_var(--accent)]",
  hard: "shadow-[4px_4px_0_0_var(--accent)] hover:shadow-[2px_2px_0_0_var(--accent)]",
};

const linkHovers: Record<Theme["style"]["linkHover"], string> = {
  lift: "hover:-translate-y-0.5",
  glow: "hover:shadow-[0_0_30px_-6px_var(--accent)]",
  shine: "p-shine",
  none: "",
};

const avatarShapes: Record<Theme["effects"]["avatarShape"], string> = {
  circle: "rounded-full",
  rounded: "rounded-[30%]",
  square: "rounded-lg",
  hexagon: "[clip-path:polygon(25%_3%,75%_3%,100%_50%,75%_97%,25%_97%,0_50%)]",
};

const avatarFrames: Record<Theme["effects"]["avatarFrame"], string> = {
  gradient: "p-[2px] bg-[conic-gradient(from_200deg,var(--accent),#7cc4ff,#ff8a6b,var(--accent))]",
  none: "",
  accent: "p-[3px] bg-(--accent)",
  glow: "p-[2px] bg-(--accent) drop-shadow-[0_0_18px_var(--accent)]",
  pulse: "p-[2px] bg-(--accent) p-avatar-pulse",
  dashed: "p-[3px] p-avatar-dashed",
};

const nameEffects: Record<Theme["effects"]["name"], string> = {
  none: "",
  typewriter: "p-name-typewriter",
  glitch: "p-name-glitch",
  gradient: "p-name-gradient",
  glow: "p-name-glow",
  wave: "p-name-wave",
};

function Avatar({ data }: { data: ProfileViewData }) {
  const { avatarShape, avatarFrame } = data.theme.effects;
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  const shape = avatarShapes[avatarShape];
  return (
    <div className={cn("size-24 shrink-0", shape, avatarFrames[avatarFrame])}>
      {data.avatarKey ? (
        // Avatars are pre-sized 400×400 WebP served from our own origin.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/media/${data.avatarKey}`}
          alt=""
          width={96}
          height={96}
          className={cn("size-full bg-ink-900 object-cover", shape)}
        />
      ) : (
        <div
          className={cn(
            "grid size-full place-items-center bg-ink-900 font-display text-4xl text-ink-100",
            shape,
          )}
          aria-hidden
        >
          {initial}
        </div>
      )}
    </div>
  );
}

function Name({ text, effect }: { text: string; effect: Theme["effects"]["name"] }) {
  const cls = "text-2xl font-semibold tracking-tight text-balance break-words";
  if (effect === "wave") {
    // Each letter bobs on its own delay; screen readers get the plain name.
    return (
      <h1 className={cls} aria-label={text}>
        {Array.from(text).map((ch, i) => (
          <span
            key={i}
            aria-hidden
            className="p-wave-letter inline-block whitespace-pre"
            style={{ "--i": i } as CSSProperties}
          >
            {ch}
          </span>
        ))}
      </h1>
    );
  }
  return (
    <h1
      className={cn(cls, nameEffects[effect])}
      data-text={text}
      style={
        effect === "typewriter"
          ? ({ "--chars": Array.from(text).length } as CSSProperties)
          : undefined
      }
    >
      {text}
    </h1>
  );
}

/** @username, pronouns, location and the view counter. */
function MetaLine({ data }: { data: ProfileViewData }) {
  const x = data.extras;
  const items: ReactNode[] = [];
  if (data.theme.style.showUsername) items.push(<span className="font-mono">@{data.slug}</span>);
  if (x?.pronouns) items.push(<span>{x.pronouns}</span>);
  if (x?.location)
    items.push(
      <span className="inline-flex items-center gap-1">
        <MapPin className="size-3" aria-hidden />
        <span className="sr-only">Location:</span>
        {x.location}
      </span>,
    );
  if (x?.showViews && data.viewCount !== undefined)
    items.push(
      <span className="inline-flex items-center gap-1">
        <Eye className="size-3" aria-hidden />
        {new Intl.NumberFormat("en").format(data.viewCount)}{" "}
        {data.viewCount === 1 ? "view" : "views"}
      </span>,
    );
  if (items.length === 0) return null;
  return (
    <p
      className={cn(
        "mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-(--p-faint)",
        data.theme.style.align === "left" ? "justify-start" : "justify-center",
      )}
    >
      {items.map((item, i) => (
        <Fragment key={i}>{item}</Fragment>
      ))}
    </p>
  );
}

function Header({ data, preview }: { data: ProfileViewData; preview: boolean }) {
  const { style, effects, banner, music } = data.theme;
  const left = style.align === "left";
  const x = data.extras;
  return (
    <div
      className={cn("flex flex-col", left ? "items-start text-left" : "items-center text-center")}
    >
      {banner ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/media/${banner.key}`}
          alt=""
          className={cn(
            "aspect-[3/1] object-cover",
            style.layout === "card"
              ? "-mx-5 -mt-8 w-[calc(100%+2.5rem)] max-w-none self-stretch rounded-t-(--radius-pane) sm:-mx-8 sm:w-[calc(100%+4rem)]"
              : "w-full rounded-(--p-radius)",
          )}
        />
      ) : null}
      <div className={cn(banner && "relative -mt-12", banner && left && "ml-4")}>
        <Avatar data={data} />
      </div>
      <div
        className={cn(
          "mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-1",
          left ? "justify-start" : "justify-center",
        )}
      >
        <Name text={data.displayName} effect={effects.name} />
        <Badges badges={data.badges ?? []} />
      </div>
      <MetaLine data={data} />
      {x?.status.text || x?.status.emoji ? (
        <p className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-(--p-border) bg-(--p-item) px-3 py-1 text-[0.8125em] text-(--p-muted)">
          {x.status.emoji ? <span aria-hidden>{x.status.emoji}</span> : null}
          <span className="truncate">{x.status.text}</span>
        </p>
      ) : null}
      {data.bio ? (
        <p className="mt-4 max-w-sm text-[0.9375em] leading-relaxed break-words whitespace-pre-line text-(--p-muted)">
          {data.bio}
        </p>
      ) : null}
      <SocialRow
        socials={data.blocks.filter((b) => b.type === "social")}
        preview={preview}
        align={style.align}
      />
      {data.id && (x?.discordId || x?.lastfm) ? (
        <LivePresence profileId={data.id} preview={preview} align={style.align} />
      ) : null}
      {music ? (
        <MusicPlayer src={`/media/${music.key}`} title={music.title} preview={preview} />
      ) : null}
    </div>
  );
}

function Blocks({ data, preview }: { data: ProfileViewData; preview: boolean }) {
  const { theme } = data;
  const { style } = theme;
  const minimal = style.layout === "minimal";
  return (
    <ul className="grid gap-(--p-gap)" aria-label="Links">
      {data.blocks.map((b) => {
        if (b.type === "header") {
          return (
            <li
              key={b.id}
              className={cn(
                "pt-4 pb-0.5 font-mono text-[0.6875rem] tracking-[0.18em] text-(--p-faint) uppercase",
                style.align === "left" ? "text-left" : "text-center",
              )}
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
        if ((CONTENT_TYPES as readonly string[]).includes(b.type)) {
          return (
            <li key={b.id}>
              <ContentBlock block={b} align={style.align} preview={preview} />
            </li>
          );
        }
        if (b.type !== "link") return null;
        // Public pages get `lock` as a string; the editor preview has the stored `{ type }`.
        const rawLock = (b.data as { lock?: string | { type?: string } } | undefined)?.lock;
        const lock = typeof rawLock === "string" ? rawLock : rawLock?.type;
        const locked = lock === "password" || lock === "age";
        const inner = (
          <>
            <span className="min-w-0 flex-1">
              {b.featured ? (
                <span className="block text-[0.625rem] font-semibold tracking-wider uppercase opacity-70">
                  Featured
                </span>
              ) : null}
              <span className="block truncate font-medium">{b.title}</span>
              {!b.featured && !minimal ? (
                <span className="block truncate font-mono text-[0.6875rem] text-(--p-faint)">
                  {locked ? (lock === "age" ? "18+" : "locked") : hostOf(b.url)}
                </span>
              ) : null}
            </span>
            {locked ? (
              <>
                <Lock className="size-4 shrink-0 opacity-60" aria-hidden />
                {b.featured || minimal ? (
                  <span className="sr-only">{lock === "age" ? "(18+)" : "(locked)"}</span>
                ) : null}
              </>
            ) : null}
            <ArrowUpRight
              className="size-4 shrink-0 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </>
        );
        const cls = cn(
          "group relative flex items-center gap-3 overflow-hidden rounded-(--radius-control) px-4 py-3.5 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-(--ease-spring)",
          b.featured
            ? "bg-(--accent) py-4 text-(--on-accent) shadow-[0_10px_30px_-12px_var(--accent)]"
            : minimal
              ? buttonStyles.minimal
              : buttonStyles[theme.button],
          !b.featured && buttonShadows[style.buttonShadow],
          linkHovers[style.linkHover],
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
      {data.blocks.every((b) => b.type === "social") ? (
        <li className="mt-2 text-center text-sm text-(--p-faint)">Nothing here yet.</li>
      ) : null}
    </ul>
  );
}

/**
 * A profile: avatar, name, bio and blocks, styled entirely by theme variables. Has no client JS
 * of its own. `preview` renders links as inert so the dashboard never records clicks.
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
  const { layout } = theme.style;
  const carded = layout === "card" || layout === "split";
  const header = <Header data={data} preview={preview} />;
  const blocks = <Blocks data={data} preview={preview} />;
  return (
    <div
      style={themeVars(theme)}
      data-layout={layout}
      className={cn(
        "mx-auto w-full font-(family-name:--p-font) text-(--p-text)",
        layout === "split" && !preview ? "max-w-[58rem]" : "max-w-[34rem]",
        layout === "full" && "max-w-[40rem]",
        theme.motion && !preview && "animate-rise",
        !theme.motion && "p-still",
        className,
      )}
    >
      <div
        data-profile-card={carded ? "" : undefined}
        className={cn(
          carded ? "glass rounded-(--radius-pane) px-5 pt-8 pb-6 sm:px-8" : "px-1 pt-4 pb-2",
          carded && theme.mode === "dark" && "glass-prism",
          layout === "split" &&
            !preview &&
            "md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:items-start md:gap-10 md:p-10",
        )}
      >
        <div className={cn(layout === "split" && !preview && "md:sticky md:top-10")}>{header}</div>
        <div className={cn("mt-8", layout === "split" && !preview && "md:mt-0")}>{blocks}</div>
      </div>
    </div>
  );
}
