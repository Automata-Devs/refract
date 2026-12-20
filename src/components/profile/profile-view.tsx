import { ArrowUpRight, Eye, Globe, Hash, Link2, Lock, Mail, MapPin, Phone } from "lucide-react";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { siDiscord } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { shownBadges } from "@/lib/badges";
import { cn } from "@/lib/cn";
import { readLinkIcon } from "@/lib/link-icons";
import { platformOf } from "@/lib/platforms";
import { themeVars } from "@/lib/themes";
import type { GrantedBadge, ProfileExtras, TeamBadge } from "@/lib/validation/details";
import type { Theme } from "@/lib/validation/theme";
import { CONTENT_TYPES } from "@/lib/validation/blocks";
import { ContentBlock } from "./content-block";
import { Badges } from "./badges";
import { EmbedBlock } from "./embed-block";
import { LinkSymbolIcon } from "./link-symbol";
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
  /** Badges staff gave the page. */
  badges?: GrantedBadge[];
  /** Badges from the owner's Refract role. Public pages leave out ones the owner took off, so a
   * hidden role isn't sent to visitors. */
  team?: TeamBadge[];
  viewCount?: number;
  /** When the owner joined, for the Early supporter and anniversary badges. */
  joinedAt?: string;
  /** The owner has Refract Prism, for its badge. */
  premium?: boolean;
  /** The owner's account number, shown as "UID #12" unless they turned it off. */
  uid?: number;
  /** The owner's linked Discord user id, when they chose to show it. */
  discord?: string | null;
};

const visibleBadges = (data: ProfileViewData) =>
  shownBadges({
    team: data.team,
    granted: data.badges ?? [],
    extras: data.extras,
    viewCount: data.viewCount,
    joinedAt: data.joinedAt,
    premium: data.premium,
  });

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
  glass:
    "border border-(--p-border) bg-(--p-item) shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] hover:bg-(--p-item-hover) backdrop-blur-md",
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

const AVATAR_SIZES = { md: "size-16", lg: "size-[5.5rem]", xl: "size-28" } as const;

function Avatar({
  data,
  size = "lg",
}: {
  data: ProfileViewData;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const { avatarShape, avatarFrame } = data.theme.effects;
  const initial = (data.displayName.trim()[0] ?? data.slug[0] ?? "?").toUpperCase();
  const shape = avatarShapes[avatarShape];
  return (
    <div className={cn("shrink-0", AVATAR_SIZES[size], shape, avatarFrames[avatarFrame])}>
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

function Name({
  text,
  effect,
  preview,
}: {
  text: string;
  effect: Theme["effects"]["name"];
  /** In the dashboard preview the name is not the page's main heading. */
  preview: boolean;
}) {
  const H = preview ? "h2" : "h1";
  const cls = "text-2xl font-semibold tracking-tight text-balance break-words";
  if (effect === "wave") {
    // Each letter bobs on its own delay; screen readers get the plain name.
    return (
      <H className={cls} aria-label={text}>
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
        effect === "typewriter"
          ? ({ "--chars": Array.from(text).length } as CSSProperties)
          : undefined
      }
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
function metaItems(data: ProfileViewData, part: "who" | "where" | "all") {
  const x = data.extras;
  const items: ReactNode[] = [];
  if (part !== "where") {
    if (data.theme.style.showUsername) items.push(<span className="font-mono">@{data.slug}</span>);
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

function MetaLine({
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

function Status({ data, className }: { data: ProfileViewData; className?: string }) {
  const status = data.extras?.status;
  if (!status?.text && !status?.emoji) return null;
  return (
    <p
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-(--p-border) bg-(--p-item) px-3 py-1 text-[0.8125em] text-(--p-muted)",
        className,
      )}
    >
      {status.emoji ? <span aria-hidden>{status.emoji}</span> : null}
      <span className="truncate">{status.text}</span>
    </p>
  );
}

function Bio({ text, className }: { text: string; className?: string }) {
  if (!text) return null;
  return (
    <p
      className={cn(
        "text-[0.9375em] leading-relaxed break-words whitespace-pre-line text-(--p-muted)",
        className,
      )}
    >
      {text}
    </p>
  );
}

/** Socials, live presence and music: the things that sit under the bio in every layout. */
function Extras({
  data,
  preview,
  align,
}: {
  data: ProfileViewData;
  preview: boolean;
  align: "center" | "left";
}) {
  const x = data.extras;
  const { music, enter } = data.theme;
  return (
    <>
      <SocialRow
        socials={data.blocks.filter((b) => b.type === "social")}
        preview={preview}
        align={align}
      />
      {data.id && (x?.discordId || x?.lastfm) ? (
        <LivePresence profileId={data.id} preview={preview} align={align} />
      ) : null}
      {music ? (
        <MusicPlayer
          src={`/media/${music.key}`}
          title={music.title}
          preview={preview}
          playOnEnter={enter.enabled && enter.music}
        />
      ) : null}
    </>
  );
}

function Banner({ data, bleed }: { data: ProfileViewData; bleed: string | false }) {
  const { banner } = data.theme;
  if (!banner) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/media/${banner.key}`}
      alt=""
      className={cn(
        "aspect-[3/1] object-cover",
        bleed
          ? cn("max-w-none self-stretch rounded-t-(--radius-pane)", bleed)
          : "w-full rounded-(--p-radius)",
      )}
    />
  );
}

/** Centred or left-aligned stack: avatar, name, facts, status, bio, then the extras. */
function Header({ data, preview }: { data: ProfileViewData; preview: boolean }) {
  const { style, effects, banner } = data.theme;
  const left = style.align === "left";
  const bleed =
    style.layout === "card"
      ? "-mx-5 -mt-7 w-[calc(100%+2.5rem)] sm:-mx-7 sm:w-[calc(100%+3.5rem)]"
      : style.layout === "bento"
        ? "-mx-5 -mt-7 w-[calc(100%+2.5rem)]"
        : false;
  return (
    <div
      className={cn("flex flex-col", left ? "items-start text-left" : "items-center text-center")}
    >
      <Banner data={data} bleed={bleed} />
      <div className={cn(banner && "relative -mt-12", banner && left && "ml-4")}>
        <Avatar data={data} />
      </div>
      <div
        className={cn(
          "mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1",
          left ? "justify-start" : "justify-center",
        )}
      >
        <Name text={data.displayName} effect={effects.name} preview={preview} />
        <Badges badges={visibleBadges(data)} />
      </div>
      <MetaLine items={metaItems(data, "all")} align={style.align} className="mt-1" />
      <Status data={data} className="mt-2.5" />
      <Bio text={data.bio} className="mt-3 max-w-sm" />
      <Extras data={data} preview={preview} align={style.align} />
    </div>
  );
}

/** Compact header: the avatar beside the name, everything else left-aligned below. */
function InlineHeader({ data, preview }: { data: ProfileViewData; preview: boolean }) {
  const { effects } = data.theme;
  return (
    <div className="flex flex-col items-start text-left">
      <Banner data={data} bleed="-mx-5 -mt-5 mb-4 w-[calc(100%+2.5rem)]" />
      <div className="flex w-full min-w-0 items-center gap-4">
        <Avatar data={data} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 [&_h1]:text-xl [&_h2]:text-xl">
            <Name text={data.displayName} effect={effects.name} preview={preview} />
            <Badges badges={visibleBadges(data)} />
          </div>
          <MetaLine items={metaItems(data, "who")} align="left" className="mt-0.5" />
          <Status data={data} className="mt-2" />
        </div>
      </div>
      <Bio text={data.bio} className="mt-3.5" />
      <Extras data={data} preview={preview} align="left" />
    </div>
  );
}

/** The icon for a link: the platform's own mark when we know it, a generic one otherwise. */
function LinkGlyph({ url, className }: { url: string | null; className?: string }) {
  const p = platformOf(url);
  if (p.icon) return <BrandIcon icon={p.icon} className={className} />;
  if (p.name === "Email") return <Mail className={className} aria-hidden />;
  if (p.name === "Phone") return <Phone className={className} aria-hidden />;
  return url ? (
    <Globe className={className} aria-hidden />
  ) : (
    <Link2 className={className} aria-hidden />
  );
}

/**
 * The icon in front of a link: the creator's emoji or symbol, the platform's logo, or nothing.
 * `generic` adds a globe for unknown sites, for layouts that always draw an icon box.
 */
function linkIconOf(b: ProfileViewBlock, generic: boolean): ReactNode {
  const icon = readLinkIcon(b.data);
  if (icon.kind === "none") return null;
  if (icon.kind === "emoji")
    return (
      <span aria-hidden className="grid place-items-center leading-none">
        {icon.value}
      </span>
    );
  if (icon.kind === "symbol")
    return <LinkSymbolIcon name={icon.name} className="size-[1.125rem]" />;
  if (generic) return <LinkGlyph url={b.url} className="size-[1.125rem]" />;
  const p = platformOf(b.url);
  return p.icon ? <BrandIcon icon={p.icon} className="size-[1.125rem]" /> : null;
}

function lockOf(b: ProfileViewBlock) {
  // Public pages get `lock` as a string; the editor preview has the stored `{ type }`.
  const raw = (b.data as { lock?: string | { type?: string } } | undefined)?.lock;
  const lock = typeof raw === "string" ? raw : raw?.type;
  return lock === "password" || lock === "age" ? lock : null;
}

/**
 * Tiles that would sit alone in their row of two (before a full-width block, or last): they
 * stretch across both columns instead, so the grid has no holes and the order stays as set.
 */
export function loneTiles(blocks: ProfileViewBlock[]) {
  const lone = new Set<string>();
  let open: string | null = null; // a tile waiting for a neighbour
  for (const b of blocks) {
    if (b.type === "social") continue;
    if (b.type === "link" && !b.featured) {
      open = open ? null : b.id;
      continue;
    }
    if (open) lone.add(open);
    open = null;
  }
  if (open) lone.add(open);
  return lone;
}

function Blocks({
  data,
  preview,
  tiles = false,
}: {
  data: ProfileViewData;
  preview: boolean;
  /** Two columns of square-ish tiles instead of a single list of buttons. */
  tiles?: boolean;
}) {
  const { theme } = data;
  const { style } = theme;
  const minimal = style.layout === "minimal";
  const wide = tiles ? "col-span-2" : undefined;
  const lone = tiles ? loneTiles(data.blocks) : new Set<string>();
  const rowIcons =
    !tiles && data.blocks.some((b) => b.type === "link" && linkIconOf(b, false) !== null);
  return (
    <ul
      className={cn("grid gap-(--p-gap)", tiles && "grid-cols-2 gap-[calc(var(--p-gap)+0.25rem)]")}
      aria-label="Links"
    >
      {data.blocks.map((b) => {
        if (b.type === "header") {
          return (
            <li
              key={b.id}
              className={cn(
                "pt-4 pb-0.5 font-mono text-[0.6875rem] tracking-[0.18em] text-(--p-faint) uppercase",
                style.align === "left" || tiles ? "text-left" : "text-center",
                tiles && "col-span-2 px-1 pt-3",
              )}
            >
              {b.title}
            </li>
          );
        }
        if (b.type === "embed") {
          return (
            <li key={b.id} className={wide}>
              <EmbedBlock url={b.url ?? ""} title={b.title} preview={preview} />
            </li>
          );
        }
        if ((CONTENT_TYPES as readonly string[]).includes(b.type)) {
          return (
            <li key={b.id} className={wide}>
              <ContentBlock block={b} align={style.align} preview={preview} />
            </li>
          );
        }
        if (b.type !== "link") return null;
        const lock = lockOf(b);
        const lockNote = lock === "age" ? "18+" : "locked";
        const arrow = (
          <ArrowUpRight
            className="size-4 shrink-0 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        );

        let cls: string;
        let inner: ReactNode;
        if (tiles) {
          const row = b.featured || lone.has(b.id);
          cls = cn(
            "group relative flex h-full overflow-hidden rounded-[calc(var(--p-radius)+6px)] p-3.5 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-(--ease-spring)",
            row ? "items-center gap-3 pr-10" : "min-h-[7.25rem] flex-col justify-between gap-4",
            b.featured
              ? "bg-(--accent) text-(--on-accent) shadow-[0_14px_36px_-16px_var(--accent)]"
              : buttonStyles[theme.button === "minimal" ? "glass" : theme.button],
            !b.featured && buttonShadows[style.buttonShadow],
            linkHovers[style.linkHover],
          );
          const glyph = lock ? (
            <Lock className="size-[1.125rem]" aria-hidden />
          ) : (
            linkIconOf(b, true)
          );
          inner = (
            <>
              {glyph ? (
                <span
                  aria-hidden
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-[calc(var(--p-radius)*0.6+4px)]",
                    b.featured ? "bg-black/10" : "bg-(--p-item) text-(--accent)",
                  )}
                >
                  {glyph}
                </span>
              ) : null}
              <span className="min-w-0">
                {b.featured ? (
                  <span className="block text-[0.625rem] font-semibold tracking-wider uppercase opacity-70">
                    Featured
                  </span>
                ) : null}
                <span
                  className={cn("font-medium break-words", row ? "block truncate" : "line-clamp-2")}
                >
                  {b.title}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block truncate font-mono text-[0.6875rem]",
                    b.featured ? "opacity-70" : "text-(--p-faint)",
                  )}
                >
                  {lock ? lockNote : hostOf(b.url)}
                </span>
              </span>
              <span
                className={cn("absolute right-3.5", row ? "top-1/2 -translate-y-1/2" : "top-3.5")}
              >
                {arrow}
              </span>
            </>
          );
        } else {
          cls = cn(
            "group relative flex items-center gap-3 overflow-hidden rounded-(--radius-control) px-4 py-3 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-(--ease-spring)",
            b.featured
              ? "bg-(--accent) py-3.5 text-(--on-accent) shadow-[0_10px_30px_-12px_var(--accent)]"
              : minimal
                ? buttonStyles.minimal
                : buttonStyles[theme.button],
            !b.featured && buttonShadows[style.buttonShadow],
            linkHovers[style.linkHover],
          );
          const glyph = lock ? null : linkIconOf(b, false);
          inner = (
            <>
              {/* One icon column for the whole list, so titles line up when only some have one. */}
              {rowIcons ? (
                <span
                  aria-hidden
                  className="grid size-5 shrink-0 place-items-center text-[1.0625rem]"
                >
                  {glyph}
                </span>
              ) : null}
              <span className="min-w-0 flex-1">
                {b.featured ? (
                  <span className="block text-[0.625rem] font-semibold tracking-wider uppercase opacity-70">
                    Featured
                  </span>
                ) : null}
                <span className="block truncate font-medium">{b.title}</span>
                {!b.featured && !minimal ? (
                  <span className="block truncate font-mono text-[0.6875rem] text-(--p-faint)">
                    {lock ? lockNote : hostOf(b.url)}
                  </span>
                ) : null}
              </span>
              {lock ? (
                <>
                  <Lock className="size-4 shrink-0 opacity-60" aria-hidden />
                  {b.featured || minimal ? <span className="sr-only">({lockNote})</span> : null}
                </>
              ) : null}
              {arrow}
            </>
          );
        }
        return (
          <li key={b.id} className={cn(tiles && (b.featured || lone.has(b.id)) && "col-span-2")}>
            {preview ? (
              <div className={cls}>{inner}</div>
            ) : (
              <a
                href={`/go/${b.id}`}
                className={cn(cls, "active:scale-[0.985]")}
                rel="nofollow ugc"
              >
                {inner}
              </a>
            )}
          </li>
        );
      })}
      {data.blocks.every((b) => b.type === "social") ? (
        <li className={cn("mt-2 text-center text-sm text-(--p-faint)", wide)}>Nothing here yet.</li>
      ) : null}
    </ul>
  );
}

/**
 * A profile: avatar, name, bio and blocks, styled entirely by theme variables. Has no client JS
 * of its own. `preview` renders links as inert so the dashboard never records clicks. Layouts
 * respond to the width they're given (container queries), so the dashboard preview shows the
 * phone version of every layout.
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
  const glass = cn("glass rounded-(--radius-pane)", theme.mode === "dark" && "glass-prism");
  const root = cn(
    "@container mx-auto w-full font-(family-name:--p-font) text-(--p-text)",
    theme.motion && !preview && "animate-rise",
    !theme.motion && "p-still",
    className,
  );

  if (layout === "bento") {
    return (
      <div style={themeVars(theme)} data-layout={layout} className={cn(root, "max-w-[62rem]")}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 @3xl:grid-cols-[20rem_minmax(0,1fr)] @3xl:items-start @3xl:gap-4">
          <div data-profile-card="" className={cn(glass, "px-5 pt-7 pb-5 @3xl:sticky @3xl:top-8")}>
            <Header data={data} preview={preview} />
          </div>
          <Blocks data={data} preview={preview} tiles />
        </div>
      </div>
    );
  }

  if (layout === "inline") {
    const where = metaItems(data, "where");
    return (
      <div style={themeVars(theme)} data-layout={layout} className={cn(root, "max-w-[28rem]")}>
        <div data-profile-card="" className={cn(glass, "p-5")}>
          <InlineHeader data={data} preview={preview} />
          <div className="mt-5">
            <Blocks data={data} preview={preview} />
          </div>
          {where.length ? (
            <MetaLine
              items={where}
              align="left"
              className="mt-4 justify-between border-t border-(--p-border) pt-3"
            />
          ) : null}
        </div>
      </div>
    );
  }

  const carded = layout === "card" || layout === "split";
  const split = layout === "split";
  return (
    <div
      style={themeVars(theme)}
      data-layout={layout}
      className={cn(
        root,
        split ? "max-w-[56rem]" : layout === "full" ? "max-w-[38rem]" : "max-w-[32rem]",
      )}
    >
      <div
        data-profile-card={carded ? "" : undefined}
        className={cn(
          carded ? cn(glass, "px-5 pt-7 pb-5 sm:px-7") : "px-1 pt-4 pb-2",
          split &&
            "@3xl:grid @3xl:grid-cols-[17rem_minmax(0,1fr)] @3xl:items-start @3xl:gap-10 @3xl:p-10",
        )}
      >
        <div className={cn(split && "@3xl:sticky @3xl:top-10")}>
          <Header data={data} preview={preview} />
        </div>
        <div className={cn("mt-6", split && "@3xl:mt-0")}>
          <Blocks data={data} preview={preview} />
        </div>
      </div>
    </div>
  );
}
