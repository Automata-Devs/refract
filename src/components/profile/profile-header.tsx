import { Eye, Hash, MapPin } from "lucide-react";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { siDiscord } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { shownBadges } from "@/lib/badges";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/media";
import { nameEms } from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";
import { Badges } from "./badges";
import { LivePresence } from "./presence";
import { MusicPlayer } from "./music-player";
import { SocialRow } from "./social-row";
import { TypedBio } from "./typed-bio";
import { editable, type ProfileViewData } from "./types";

const visibleBadges = (data: ProfileViewData) =>
  shownBadges({
    team: data.team,
    granted: data.badges ?? [],
    extras: data.extras,
    viewCount: data.viewCount,
    joinedAt: data.joinedAt,
    premium: data.premium,
  });

const avatarShapes: Record<Theme["effects"]["avatarShape"], string> = {
  circle: "rounded-full",
  rounded: "rounded-[30%]",
  square: "rounded-lg",
  hexagon: "[clip-path:polygon(25%_3%,75%_3%,100%_50%,75%_97%,25%_97%,0_50%)]",
};

const avatarFrames: Record<Theme["effects"]["avatarFrame"], string> = {
  gradient:
    "p-[2px] bg-[conic-gradient(from_200deg,var(--accent),color-mix(in_oklab,var(--accent)_45%,white),var(--accent))]",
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

const AVATAR_SIZES = { sm: "size-12", md: "size-16", lg: "size-[5.5rem]" } as const;

function Avatar({
  data,
  preview,
  size = "lg",
}: {
  data: ProfileViewData;
  preview: boolean;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const { avatarShape, avatarFrame } = data.theme.effects;
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  const shape = avatarShapes[avatarShape];
  return (
    <div
      className={cn("shrink-0", AVATAR_SIZES[size], shape, avatarFrames[avatarFrame])}
      {...editable(preview, "avatar")}
    >
      {data.avatarKey ? (
        // Avatars are sized in the browser before upload and served from our own origin.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaUrl(data.avatarKey)}
          alt=""
          width={96}
          height={96}
          loading={preview ? "lazy" : undefined}
          className={cn("size-full bg-ink-900 object-cover", shape)}
        />
      ) : (
        <div
          className={cn(
            "grid size-full place-items-center bg-ink-900 font-display text-ink-100",
            size === "lg" ? "text-4xl" : "text-2xl",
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

function Name({
  data,
  preview,
  huge = false,
}: {
  data: ProfileViewData;
  /** In the dashboard preview the name is not the page's main heading. */
  preview: boolean;
  /** As large as its longest word fits the page. */
  huge?: boolean;
}) {
  const H = preview ? "h2" : "h1";
  const text = data.displayName;
  const effect = data.theme.effects.name;
  const cls = cn("p-name", huge && "p-name-huge");
  const size = huge ? { "--ems": nameEms(text, data.theme) } : {};
  if (effect === "wave") {
    // Each letter bobs on its own delay; screen readers get the plain name.
    return (
      <H
        className={cls}
        aria-label={text}
        style={size as CSSProperties}
        {...editable(preview, "name")}
      >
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
      </H>
    );
  }
  return (
    <H
      className={cn(cls, nameEffects[effect])}
      data-text={text}
      style={
        {
          ...size,
          ...(effect === "typewriter" ? { "--chars": Array.from(text).length } : {}),
        } as CSSProperties
      }
      {...editable(preview, "name")}
    >
      {text}
    </H>
  );
}

const nf = new Intl.NumberFormat("en");

/**
 * The small facts under a name. `who` is @username and pronouns; `where` is location, views and
 * the UID.
 */
export function metaItems(data: ProfileViewData, part: "who" | "where" | "all") {
  const x = data.extras;
  const items: ReactNode[] = [];
  if (part !== "where") {
    if (data.theme.style.showUsername)
      items.push(
        <span className={cn(data.theme.style.sections === "label" && "font-mono")}>
          @{data.slug}
        </span>,
      );
    if (x?.pronouns) items.push(<span>{x.pronouns}</span>);
    if (data.discord)
      items.push(
        <a
          href={`https://discord.com/users/${data.discord}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          title="Discord account, linked on Refract"
        >
          <BrandIcon icon={siDiscord} className="size-3" />
          Discord
        </a>,
      );
  }
  if (part !== "who") {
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
          {nf.format(data.viewCount)} {data.viewCount === 1 ? "view" : "views"}
        </span>,
      );
    if (data.uid !== undefined && (x?.showUid ?? true))
      items.push(
        <span className="inline-flex items-center gap-1 tabular-nums" title="Account number">
          <Hash className="size-3" aria-hidden />
          <span>
            <span className="sr-only">Account number </span>UID #{nf.format(data.uid)}
          </span>
        </span>,
      );
  }
  return items;
}

export function MetaLine({
  items,
  align,
  className,
}: {
  items: ReactNode[];
  align: "center" | "left";
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-(--p-faint)",
        align === "left" ? "justify-start" : "justify-center",
        className,
      )}
    >
      {items.map((item, i) => (
        <Fragment key={i}>{item}</Fragment>
      ))}
    </p>
  );
}

function Status({
  data,
  preview,
  className,
}: {
  data: ProfileViewData;
  preview: boolean;
  className?: string;
}) {
  const status = data.extras?.status;
  if (!status?.text && !status?.emoji) return null;
  return (
    <p
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-(--p-border) bg-(--p-item) px-3 py-1 text-[0.8125em] text-(--p-muted)",
        className,
      )}
      {...editable(preview, "status")}
    >
      {status.emoji ? <span aria-hidden>{status.emoji}</span> : null}
      <span className="truncate">{status.text}</span>
    </p>
  );
}

function Bio({
  data,
  preview,
  className,
}: {
  data: ProfileViewData;
  preview: boolean;
  className?: string;
}) {
  if (!data.bio) return null;
  const typed = data.theme.motion && data.theme.effects.bio === "typewriter";
  return (
    <p
      className={cn(
        "text-[0.9375em] leading-relaxed break-words whitespace-pre-line text-(--p-muted)",
        typed && "relative w-full",
        className,
      )}
      {...editable(preview, "bio")}
    >
      {typed ? <TypedBio text={data.bio} /> : data.bio}
    </p>
  );
}

type HeaderProps = { data: ProfileViewData; preview: boolean };

/** Socials, live presence and music: the things that sit under the bio in every layout. */
function Extras({ data, preview, align }: HeaderProps & { align: "center" | "left" }) {
  const x = data.extras;
  const { music, enter } = data.theme;
  return (
    <>
      <div className="contents" {...editable(preview, "socials")}>
        <SocialRow
          socials={data.blocks.filter((b) => b.type === "social")}
          preview={preview}
          align={align}
        />
      </div>
      {data.id && (x?.discordId || x?.lastfm) ? (
        <LivePresence profileId={data.id} preview={preview} align={align} />
      ) : null}
      {music ? (
        <MusicPlayer
          src={mediaUrl(music.key)}
          title={music.title}
          preview={preview}
          playOnEnter={enter.enabled && enter.music}
        />
      ) : null}
    </>
  );
}

function Banner({ data, className }: { data: ProfileViewData; className: string }) {
  const { banner } = data.theme;
  if (!banner) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={mediaUrl(banner.key)} alt="" className={cn("aspect-[3/1] object-cover", className)} />
  );
}

/** The name with its badges beside it. */
function NameRow({
  data,
  preview,
  center = false,
  className,
}: HeaderProps & { center?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-1.5 gap-y-1",
        center && "justify-center",
        className,
      )}
    >
      <Name data={data} preview={preview} />
      <Badges badges={visibleBadges(data)} />
    </div>
  );
}

/** Centred or left-aligned stack: avatar, name, facts, status, bio, then the extras. */
export function Header({ data, preview, bleed }: HeaderProps & { bleed?: string }) {
  const { style, banner } = data.theme;
  const left = style.align === "left";
  return (
    <div
      className={cn("flex flex-col", left ? "items-start text-left" : "items-center text-center")}
    >
      <Banner
        data={data}
        className={
          bleed
            ? cn("max-w-none self-stretch rounded-t-(--radius-pane)", bleed)
            : "w-full rounded-(--p-radius)"
        }
      />
      <div className={cn(banner && "relative -mt-12", banner && left && "ml-4")}>
        <Avatar data={data} preview={preview} />
      </div>
      <NameRow data={data} preview={preview} center={!left} className="mt-4 w-full" />
      <MetaLine items={metaItems(data, "all")} align={style.align} className="mt-1" />
      <Status data={data} preview={preview} className="mt-2.5" />
      <Bio data={data} preview={preview} className="mt-3 max-w-sm" />
      <Extras data={data} preview={preview} align={style.align} />
    </div>
  );
}

/** Compact header: the avatar beside the name, everything else left-aligned below. */
export function InlineHeader({ data, preview }: HeaderProps) {
  return (
    <div className="flex flex-col items-start text-left">
      <Banner
        data={data}
        className="-mx-5 -mt-5 mb-4 w-[calc(100%+2.5rem)] max-w-none self-stretch rounded-t-(--radius-pane)"
      />
      <div className="flex w-full min-w-0 items-center gap-4">
        <Avatar data={data} preview={preview} size="md" />
        <div className="min-w-0 flex-1">
          <NameRow
            data={data}
            preview={preview}
            className={cn(data.theme.style.nameSize === "md" && "[--p-name-size:1.25rem]")}
          />
          <MetaLine items={metaItems(data, "who")} align="left" className="mt-0.5" />
          <Status data={data} preview={preview} className="mt-2" />
        </div>
      </div>
      <Bio data={data} preview={preview} className="mt-3.5" />
      <Extras data={data} preview={preview} align="left" />
    </div>
  );
}

/** The index layout's: like the top of a document, with the facts on their own line. */
export function IndexHeader({ data, preview }: HeaderProps) {
  return (
    <div className="flex flex-col items-start text-left">
      <Banner data={data} className="mb-6 w-full rounded-(--p-radius)" />
      <div className="flex w-full min-w-0 items-center gap-3.5">
        <Avatar data={data} preview={preview} size="sm" />
        <div className="min-w-0 flex-1">
          <NameRow data={data} preview={preview} />
          <MetaLine items={metaItems(data, "all")} align="left" className="mt-0.5" />
        </div>
      </div>
      <Bio data={data} preview={preview} className="mt-4 max-w-[60ch]" />
      <Status data={data} preview={preview} className="mt-3" />
      <Extras data={data} preview={preview} align="left" />
    </div>
  );
}

/** The poster's: the name as large as it fits, with everything else small around it. */
export function PosterHeader({ data, preview }: HeaderProps) {
  const { align } = data.theme.style;
  const left = align === "left";
  const badges = visibleBadges(data);
  return (
    <div
      className={cn("flex flex-col", left ? "items-start text-left" : "items-center text-center")}
    >
      <Banner data={data} className="mb-6 w-full rounded-(--p-radius)" />
      <div className={cn("flex w-full items-center gap-3.5", !left && "flex-col")}>
        <Avatar data={data} preview={preview} size="md" />
        <div className={cn("flex min-w-0 flex-col gap-1.5", left ? "items-start" : "items-center")}>
          <MetaLine items={metaItems(data, "all")} align={align} className="text-[0.8125rem]" />
          <Status data={data} preview={preview} />
        </div>
      </div>
      <div className="@container mt-5 w-full">
        <Name data={data} preview={preview} huge />
      </div>
      {badges.length ? (
        <div className="mt-3">
          <Badges badges={badges} />
        </div>
      ) : null}
      <Bio data={data} preview={preview} className="mt-4 max-w-[46ch] text-[1.0625em]" />
      <Extras data={data} preview={preview} align={align} />
    </div>
  );
}

/** The cover's picture: the banner, else the photo, else the initial set as big as a poster. */
export function CoverPicture({ data, preview }: HeaderProps) {
  const key = data.theme.banner?.key ?? data.avatarKey;
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  return (
    <div className="p-cover" {...editable(preview, data.theme.banner ? "banner" : "avatar")}>
      {key ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(key)} alt="" className="size-full object-cover" />
      ) : (
        <div
          aria-hidden
          className="grid size-full place-items-center overflow-hidden bg-(--accent) text-(--on-accent)"
        >
          <span className="p-headline text-[80cqw] leading-none">{initial}</span>
        </div>
      )}
    </div>
  );
}

/** What goes over and under the cover picture. */
export function CoverHeader({ data, preview }: HeaderProps) {
  const { align } = data.theme.style;
  const left = align === "left";
  const badges = visibleBadges(data);
  return (
    <div
      className={cn("flex flex-col", left ? "items-start text-left" : "items-center text-center")}
    >
      <div className="@container w-full">
        <Name data={data} preview={preview} huge />
      </div>
      {badges.length ? (
        <div className="mt-2.5">
          <Badges badges={badges} />
        </div>
      ) : null}
      <MetaLine items={metaItems(data, "all")} align={align} className="mt-2.5" />
      <Status data={data} preview={preview} className="mt-3" />
      <Bio data={data} preview={preview} className="mt-3 max-w-[46ch]" />
      <Extras data={data} preview={preview} align={align} />
    </div>
  );
}
