import { ArrowUpRight, Globe, Link2, Lock, Mail, Phone, Star } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { BrandIcon } from "@/components/ui/brand-icon";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/media";
import { readLinkIcon } from "@/lib/link-icons";
import { readLinkLook, type TileSize } from "@/lib/link-look";
import { platformOf } from "@/lib/platforms";
import { CONTENT_TYPES } from "@/lib/validation/blocks";
import type { Theme } from "@/lib/validation/theme";
import { ContentBlock } from "./content-block";
import { EmbedBlock } from "./embed-block";
import { LinkSymbolIcon } from "./link-symbol";
import { editable, type ProfileViewBlock, type ProfileViewData } from "./types";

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

type Button = Theme["button"];

/** Fills behind a link. `ink` and `fill` swap when a link is featured, so it always stands out. */
const FILLED = {
  fill: "bg-(--accent) text-(--on-accent) hover:bg-[color-mix(in_oklab,var(--accent)_88%,var(--p-text))]",
  ink: "bg-(--p-text) text-(--p-inverse) hover:bg-[color-mix(in_oklab,var(--p-text)_86%,var(--accent))]",
};
const raised = (face: "accent" | "p-text") =>
  cn(
    "mb-[5px] hover:translate-y-[2px] active:translate-y-[5px]",
    face === "accent"
      ? "bg-(--accent) text-(--on-accent) shadow-[0_5px_0_color-mix(in_oklab,var(--accent)_58%,black)] hover:shadow-[0_3px_0_color-mix(in_oklab,var(--accent)_58%,black)] active:shadow-[0_0_0_color-mix(in_oklab,var(--accent)_58%,black)]"
      : "bg-(--p-text) text-(--p-inverse) shadow-[0_5px_0_color-mix(in_oklab,var(--p-text)_55%,var(--p-inverse))] hover:shadow-[0_3px_0_color-mix(in_oklab,var(--p-text)_55%,var(--p-inverse))] active:shadow-[0_0_0_color-mix(in_oklab,var(--p-text)_55%,var(--p-inverse))]",
  );

const BUTTONS: Record<Button, string> = {
  glass:
    "border border-(--p-border) bg-(--p-item) shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] hover:bg-(--p-item-hover) backdrop-blur-md",
  solid:
    "border border-[color-mix(in_oklab,var(--accent)_35%,transparent)] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] hover:bg-[color-mix(in_oklab,var(--accent)_24%,transparent)]",
  outline:
    "border-[1.5px] border-[color-mix(in_oklab,var(--p-text)_30%,transparent)] hover:border-(--accent)",
  minimal: "rounded-none! border-b border-(--p-border) px-1 hover:border-(--accent)",
  fill: FILLED.fill,
  ink: FILLED.ink,
  raised: raised("accent"),
};

const isFilled = (b: Button) => b === "fill" || b === "ink" || b === "raised";

const featuredStyle = (b: Button) =>
  b === "fill"
    ? FILLED.ink
    : b === "raised"
      ? raised("p-text")
      : cn(FILLED.fill, b !== "ink" && "shadow-[0_10px_30px_-12px_var(--accent)]");

const SHADOWS: Record<Theme["style"]["buttonShadow"], string> = {
  none: "",
  soft: "shadow-[0_10px_28px_-14px_rgb(0_0_0/0.6)]",
  glow: "shadow-[0_0_26px_-8px_var(--accent)]",
  hard: "shadow-[4px_4px_0_0_var(--accent)] hover:shadow-[2px_2px_0_0_var(--accent)]",
};
/** A hard shadow in the button's own colour would vanish, so filled ones cast the text colour. */
const HARD_FILLED = "shadow-[4px_4px_0_0_var(--p-text)] hover:shadow-[2px_2px_0_0_var(--p-text)]";

const HOVERS: Record<Theme["style"]["linkHover"], string> = {
  lift: "hover:-translate-y-0.5",
  glow: "hover:shadow-[0_0_30px_-6px_var(--accent)]",
  shine: "p-shine",
  none: "",
};

/** Everything a button's surface needs, for lists and tiles alike. */
function surfaceOf(theme: Theme, featured: boolean) {
  const { button } = theme;
  const { buttonShadow, linkHover } = theme.style;
  if (button === "raised") return featured ? raised("p-text") : raised("accent");
  return cn(
    featured ? featuredStyle(button) : BUTTONS[button],
    !featured &&
      (buttonShadow === "hard" && isFilled(button) ? HARD_FILLED : SHADOWS[buttonShadow]),
    HOVERS[linkHover],
  );
}

/** A button on its own, for picking a style. Needs the theme's variables around it. */
export function ButtonSample({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-10 items-center justify-center rounded-(--radius-control) px-4 text-[0.8125rem] font-medium",
        surfaceOf(theme, false),
      )}
    >
      {children}
    </span>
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

type Placed = Exclude<TileSize, "auto">;

/**
 * The size every link gets in the two-column grid, so there are never holes and the order stays
 * as set: a tile left alone in its row stretches across, and a tall one whose neighbour runs out
 * shrinks back to one row. Featured links and everything that isn't a link take the full width.
 */
export function placeTiles(blocks: ProfileViewBlock[]): Map<string, Placed> {
  const out = new Map<string, Placed>();
  /** The column still open next to a tile, and how many rows of it are left. */
  let open: { id: string; rows: number; filled: boolean } | null = null;
  const close = () => {
    if (!open) return;
    const size = out.get(open.id)!;
    if (open.filled) out.set(open.id, "small");
    else out.set(open.id, size === "tall" ? "large" : "wide");
    open = null;
  };
  for (const b of blocks) {
    if (b.type === "social") continue;
    if (b.type !== "link") {
      close();
      continue;
    }
    const wanted = readLinkLook(b.data).size;
    if (b.featured || wanted === "wide" || wanted === "large") {
      close();
      out.set(b.id, wanted === "large" ? "large" : "wide");
      continue;
    }
    const rows = wanted === "tall" ? 2 : 1;
    out.set(b.id, wanted === "tall" ? "tall" : "small");
    const now = open as { id: string; rows: number; filled: boolean } | null;
    if (!now) open = { id: b.id, rows, filled: false };
    else if (now.rows === rows) open = null;
    else if (now.rows > rows) open = { id: now.id, rows: now.rows - rows, filled: true };
    else open = { id: b.id, rows: rows - now.rows, filled: true };
  }
  close();
  return out;
}

const thumb = (key: string, className: string) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={mediaUrl(key)}
    alt=""
    loading="lazy"
    decoding="async"
    className={cn("bg-(--p-item) object-cover", className)}
  />
);

const press = "active:scale-[0.985]";
const motion =
  "transition-[transform,translate,scale,background-color,border-color,box-shadow] duration-200 ease-(--ease-spring)";

/** One link: an inert box in previews (so the dashboard never records clicks), a real one live. */
function LinkBox({
  block,
  preview,
  className,
  children,
}: {
  block: ProfileViewBlock;
  preview: boolean;
  className: string;
  children: ReactNode;
}) {
  return preview ? (
    <div className={className} {...editable(true, `block:${block.id}`)}>
      {children}
    </div>
  ) : (
    <a href={`/go/${block.id}`} className={className} rel="nofollow ugc">
      {children}
    </a>
  );
}

const Arrow = ({ className }: { className?: string }) => (
  <ArrowUpRight
    className={cn(
      "size-4 shrink-0 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
      className,
    )}
    aria-hidden
  />
);

type LinkProps = { block: ProfileViewBlock; theme: Theme; preview: boolean };

function partsOf(b: ProfileViewBlock) {
  const lock = lockOf(b);
  const look = readLinkLook(b.data);
  const lockNote = lock === "age" ? "18+" : lock ? "locked" : "";
  return { lock, lockNote, look, sub: lockNote || look.note || hostOf(b.url) };
}

/** Being featured shows as a colour, so it's said too. */
function Title({ block: b }: Pick<LinkProps, "block">) {
  return (
    <>
      {b.featured ? <span className="sr-only">Featured: </span> : null}
      {b.title}
    </>
  );
}

function TileLink({ block: b, theme, preview, size }: LinkProps & { size: Placed }) {
  const { lock, look, sub } = partsOf(b);
  const row = size === "wide" && !look.image;
  const filled = b.featured || isFilled(theme.button);
  const glyph = lock ? (
    <Lock className="size-[1.125rem]" aria-hidden />
  ) : (
    linkIconOf(b, !look.image)
  );
  return (
    <LinkBox
      block={b}
      preview={preview}
      className={cn(
        "group relative isolate flex h-full overflow-hidden rounded-[calc(var(--p-radius)+6px)] p-3.5",
        motion,
        press,
        row ? "items-center gap-3 pr-10" : "flex-col justify-between gap-4",
        size === "small" && "min-h-[7.25rem]",
        size === "wide" && look.image && "min-h-[8.5rem]",
        (size === "tall" || size === "large") && "min-h-[calc(14.5rem+var(--p-gap)+0.25rem)]",
        look.image
          ? "border border-(--p-border) text-white"
          : surfaceOf(
              theme.button === "minimal" ? { ...theme, button: "glass" } : theme,
              b.featured,
            ),
      )}
    >
      {look.image ? (
        <>
          {thumb(
            look.image,
            "absolute inset-0 -z-10 size-full transition-transform duration-500 ease-(--ease-out-quint) group-hover:scale-[1.04]",
          )}
          <span
            aria-hidden
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(0_0_0/0.28),rgb(0_0_0/0.1)_35%,rgb(0_0_0/0.78))]"
          />
        </>
      ) : null}
      {glyph ? (
        <span
          aria-hidden
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-[calc(var(--p-radius)*0.6+4px)]",
            look.image
              ? "bg-black/45 text-white"
              : filled
                ? "bg-[color-mix(in_oklab,currentColor_12%,transparent)]"
                : "bg-(--p-item) text-(--accent)",
          )}
        >
          {glyph}
        </span>
      ) : null}
      <span className={cn("min-w-0", !glyph && !row && "mt-auto")}>
        <span
          className={cn(
            "font-medium break-words",
            row ? "block truncate" : "line-clamp-2",
            size === "large" && "text-lg",
          )}
        >
          <Title block={b} />
        </span>
        <span
          className={cn(
            "mt-0.5 block truncate text-xs",
            look.image ? "text-white/85" : filled ? "opacity-(--p-dim)" : "text-(--p-faint)",
          )}
        >
          {sub}
        </span>
      </span>
      <span className={cn("absolute right-3.5", row ? "top-1/2 -translate-y-1/2" : "top-3.5")}>
        <Arrow />
      </span>
    </LinkBox>
  );
}

/** A button in a list. `big` is the poster's: the title in the headline font. */
function ButtonLink({
  block: b,
  theme,
  preview,
  icons,
  big = false,
}: LinkProps & { icons: boolean; big?: boolean }) {
  const { lock, lockNote, look, sub } = partsOf(b);
  const minimal = theme.style.layout === "minimal" || theme.button === "minimal";
  const skin = minimal && !b.featured ? { ...theme, button: "minimal" as const } : theme;
  const filled = b.featured || isFilled(theme.button);
  const glyph = lock ? null : linkIconOf(b, true);
  const quiet = theme.style.layout === "minimal" && !look.note;
  return (
    <LinkBox
      block={b}
      preview={preview}
      className={cn(
        "group relative flex items-center gap-3 overflow-hidden rounded-(--radius-control)",
        motion,
        theme.button !== "raised" && press,
        look.image ? "min-h-15 py-2 pr-4 pl-2" : "px-4 py-3",
        b.featured && !look.image && "py-3.5",
        surfaceOf(skin, b.featured),
      )}
    >
      {look.image ? (
        thumb(look.image, "size-11 shrink-0 rounded-[calc(var(--radius-control)-0.35rem)]")
      ) : icons ? (
        // One icon column for the whole list, so titles line up when only some have one.
        <span aria-hidden className="grid size-5 shrink-0 place-items-center text-[1.0625rem]">
          {glyph}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block font-medium",
            big
              ? "p-headline text-[clamp(1.25rem,5.5cqw,1.75rem)] leading-tight break-words"
              : "line-clamp-2 leading-snug break-words",
          )}
        >
          <Title block={b} />
        </span>
        {!quiet && (!b.featured || look.note) ? (
          <span
            className={cn(
              "text-xs",
              // A line they wrote may wrap; an address is recognisable from its start.
              look.note && !lock ? "line-clamp-2 break-words" : "block truncate",
              filled ? "opacity-(--p-dim)" : "text-(--p-faint)",
              big && "mt-0.5",
            )}
          >
            {sub}
          </span>
        ) : null}
      </span>
      {lock ? (
        <>
          <Lock className="size-4 shrink-0 opacity-60" aria-hidden />
          {b.featured || quiet ? <span className="sr-only">({lockNote})</span> : null}
        </>
      ) : null}
      <Arrow />
    </LinkBox>
  );
}

/** The poster's ruled rows: the accent sweeps in from the left under the pointer. */
function RuledLink({ block: b, preview }: LinkProps) {
  const { lock, look, sub } = partsOf(b);
  return (
    <LinkBox
      block={b}
      preview={preview}
      className={cn(
        "group relative isolate flex items-center gap-4 border-t-[1.5px] border-(--p-text) py-3.5 transition-[padding,color] duration-300 ease-(--ease-out-quint) hover:px-3 hover:text-(--on-accent)",
        "before:absolute before:inset-0 before:-z-10 before:origin-left before:bg-(--accent) before:transition-[scale] before:duration-300 before:ease-(--ease-out-quint) hover:before:scale-x-100",
        b.featured ? "px-3 text-(--on-accent) before:scale-x-100" : "before:scale-x-0",
      )}
    >
      {look.image
        ? thumb(look.image, "size-14 shrink-0 rounded-[calc(var(--p-radius)*0.5)]")
        : null}
      <span className="min-w-0 flex-1">
        <span className="p-headline block text-[clamp(1.5rem,7.5cqw,2.5rem)] leading-[1.02] break-words">
          <Title block={b} />
        </span>
        <span className="mt-1 block truncate text-sm opacity-(--p-dim)">{sub}</span>
      </span>
      {lock ? (
        <Lock className="size-5 shrink-0" aria-hidden />
      ) : (
        <Arrow className="size-6 opacity-100" />
      )}
    </LinkBox>
  );
}

/** One line per link, like a table of contents. */
function IndexLink({ block: b, preview }: LinkProps) {
  const { lock, look } = partsOf(b);
  return (
    <LinkBox
      block={b}
      preview={preview}
      className={cn(
        "group relative -mx-2.5 grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[calc(var(--p-radius)*0.75)] px-2.5 py-2.5 transition-colors duration-150 hover:bg-(--p-item-hover)",
        b.featured && "bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]",
      )}
    >
      {look.image ? (
        thumb(look.image, "size-6 -translate-x-0.5 rounded-[calc(var(--p-radius)*0.4)]")
      ) : (
        <span aria-hidden className="grid size-5 place-items-center text-(--accent)">
          {b.featured && !lock ? <Star className="size-4 fill-current" /> : linkIconOf(b, true)}
        </span>
      )}
      <span className="min-w-0 @lg:flex @lg:items-baseline @lg:gap-3">
        <span className="block min-w-0 truncate font-medium underline-offset-4 group-hover:underline @lg:shrink-0">
          <Title block={b} />
        </span>
        {look.note ? (
          <span className="block min-w-0 truncate text-[0.875em] text-(--p-muted)">
            {look.note}
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-(--p-faint)">
        {lock ? (
          <>
            <Lock className="size-3.5" aria-hidden />
            {lock === "age" ? "18+" : "locked"}
          </>
        ) : (
          <span className="max-w-[9rem] truncate">{hostOf(b.url)}</span>
        )}
      </span>
    </LinkBox>
  );
}

const SECTION: Record<Theme["style"]["sections"], string> = {
  label: "pt-4 pb-0.5 font-mono text-[0.6875rem] tracking-[0.18em] text-(--p-faint) uppercase",
  plain: "pt-5 pb-0.5 text-[0.9375em] font-semibold",
  rule: "flex items-center gap-3 pt-5 pb-0.5 text-[0.9375em] font-medium after:h-px after:min-w-6 after:flex-1 after:bg-(--p-border)",
  big: "p-headline pt-7 pb-1 text-[clamp(1.5rem,8cqw,2.125rem)] leading-none",
};

function SectionTitle({ block: b, theme, preview, left }: LinkProps & { left: boolean }) {
  const H = preview ? "h3" : "h2";
  const { sections } = theme.style;
  return (
    <H
      className={cn(
        SECTION[sections],
        "break-words",
        left ? "text-left" : "text-center",
        !left &&
          sections === "rule" &&
          "before:h-px before:min-w-6 before:flex-1 before:bg-(--p-border)",
      )}
      {...editable(preview, `block:${b.id}`)}
    >
      {b.title}
    </H>
  );
}

const enter = (i: number) => ({ "data-in": "", style: { "--i": i } as CSSProperties });

/** Embeds and content blocks look the same in every layout. */
function otherBlock(b: ProfileViewBlock, theme: Theme, preview: boolean): ReactNode {
  if (b.type === "embed") return <EmbedBlock url={b.url ?? ""} title={b.title} preview={preview} />;
  if ((CONTENT_TYPES as readonly string[]).includes(b.type))
    return <ContentBlock block={b} align={theme.style.align} preview={preview} />;
  return null;
}

const Empty = ({ className }: { className?: string }) => (
  <p className={cn("mt-2 text-center text-sm text-(--p-faint)", className)}>Nothing here yet.</p>
);

const contentOf = (blocks: ProfileViewBlock[]) => blocks.filter((b) => b.type !== "social");

export function Blocks({ data, preview }: { data: ProfileViewData; preview: boolean }) {
  const { theme } = data;
  const { layout, align } = theme.style;
  const blocks = contentOf(data.blocks);
  if (blocks.length === 0) return <Empty />;
  if (layout === "index") return <IndexBlocks blocks={blocks} theme={theme} preview={preview} />;

  const tiles = layout === "bento";
  const ruled = layout === "poster" && theme.button === "minimal";
  const sizes = tiles ? placeTiles(blocks) : null;
  const icons = !tiles && blocks.some((b) => b.type === "link" && linkIconOf(b, false) !== null);
  return (
    <ul
      className={cn(
        "grid gap-(--p-gap)",
        tiles ? "grid-cols-2 gap-[calc(var(--p-gap)+0.25rem)]" : "grid-cols-[minmax(0,1fr)]",
        ruled && "gap-0",
      )}
      aria-label="Links"
    >
      {blocks.map((b, i) => {
        const props = { block: b, theme, preview };
        if (b.type === "header")
          return (
            <li key={b.id} className={cn(tiles && "col-span-2 px-1")} {...enter(i + 1)}>
              <SectionTitle {...props} left={align === "left" || tiles || ruled} />
            </li>
          );
        if (b.type !== "link") {
          const el = otherBlock(b, theme, preview);
          return el ? (
            <li
              key={b.id}
              className={cn(tiles && "col-span-2", ruled && "my-4")}
              {...enter(i + 1)}
              {...editable(preview, `block:${b.id}`)}
            >
              {el}
            </li>
          ) : null;
        }
        const size = sizes?.get(b.id);
        return (
          <li
            key={b.id}
            className={cn(
              (size === "wide" || size === "large") && "col-span-2",
              (size === "tall" || size === "large") && "row-span-2",
              ruled && "last:border-b-[1.5px] last:border-(--p-text)",
            )}
            {...enter(i + 1)}
          >
            {size ? (
              <TileLink {...props} size={size} />
            ) : ruled ? (
              <RuledLink {...props} />
            ) : (
              <ButtonLink {...props} icons={icons} big={layout === "poster"} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Sections side by side with their titles on wide screens, like a table of contents. */
function IndexBlocks({
  blocks,
  theme,
  preview,
}: {
  blocks: ProfileViewBlock[];
  theme: Theme;
  preview: boolean;
}) {
  const sections: { title: ProfileViewBlock | null; items: ProfileViewBlock[] }[] = [];
  for (const b of blocks) {
    if (b.type === "header") sections.push({ title: b, items: [] });
    else if (sections.length) sections.at(-1)!.items.push(b);
    else sections.push({ title: null, items: [b] });
  }
  return (
    <div className="grid gap-3 @2xl:gap-6">
      {sections.map((s, n) => (
        <div
          key={s.title?.id ?? "first"}
          className="grid grid-cols-[minmax(0,1fr)] border-t border-(--p-border) pt-3 @2xl:grid-cols-[10rem_minmax(0,1fr)] @2xl:gap-x-6"
          {...enter(n + 1)}
        >
          <div className="[&>*]:pt-2.5! [&>*]:pb-1.5!">
            {s.title ? <SectionTitle block={s.title} theme={theme} preview={preview} left /> : null}
          </div>
          <ul className="grid min-w-0 content-start" aria-label={s.title?.title || "Links"}>
            {s.items.map((b) =>
              b.type === "link" ? (
                <li key={b.id}>
                  <IndexLink block={b} theme={theme} preview={preview} />
                </li>
              ) : (
                <li key={b.id} className="my-2" {...editable(preview, `block:${b.id}`)}>
                  {otherBlock(b, theme, preview)}
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
