"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  CircleHelp,
  Ellipsis,
  Eye,
  SquareCode,
  EyeOff,
  Globe,
  GripVertical,
  Heading,
  Image as ImageIcon,
  Images,
  Import,
  Minus,
  MonitorPlay,
  Plus,
  Star,
  Timer,
  Trash2,
  Type,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ComponentProps } from "react";
import { LinkSymbolIcon } from "@/components/profile/link-symbol";
import { hostOf } from "@/components/profile/profile-links";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { Menu } from "@/components/ui/menu";
import { BrandIcon } from "@/components/ui/brand-icon";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { CONTENT_TYPES, type ContentType } from "@/lib/validation/blocks";
import { readLinkIcon, type LinkIcon } from "@/lib/link-icons";
import { NOTE_MAX, readLinkLook, TILE_SIZES, type LinkLook, type TileSize } from "@/lib/link-look";
import { mediaUrl } from "@/lib/media";
import { platformOf } from "@/lib/platforms";
import { readLinkAccess } from "@/lib/validation/link-access";
import { LINK_TITLE_MAX } from "@/lib/validation/profile";
import {
  addEmbed,
  addHeader,
  addLink,
  reorderLinks,
  setLinkVisible,
  updateHeader,
  updateLink,
  updateLinkAccess,
  updateLinkSettings,
} from "./actions";
import { usePageId } from "./page-context";
import { accessInput, initialAccess, LinkAccessFields } from "./link-access-fields";
import { CONTENT_LABELS, ContentForm } from "./content-forms";
import { MoreSettings, SectionTitle, Segmented, Switch } from "./controls";
import { LinkIconPicker } from "./link-icon-picker";
import { ImportLinks } from "./import-links";
import { MediaUpload } from "./media-upload";

export type EditorBlock = {
  id: string;
  type: "link" | "header" | "embed" | "social" | ContentType;
  title: string;
  url: string;
  data: Record<string, unknown>;
  visible: boolean;
  featured: boolean;
  startsAt: string | null;
  endsAt: string | null;
  /** Disabled by moderation: hidden from the public page and not editable. */
  flagged?: boolean;
};

/** ISO → value for <input type="datetime-local"> in the visitor's own time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const fromLocalInput = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v ? new Date(v).toISOString() : null;

const CONTENT_ICONS: Record<ContentType, typeof Heading> = {
  text: Type,
  image: ImageIcon,
  gallery: Images,
  countdown: Timer,
  divider: Minus,
  faq: CircleHelp,
  card: SquareCode,
};

const isContent = (t: string): t is ContentType => (CONTENT_TYPES as readonly string[]).includes(t);

/** What can be added besides a link, with what it's good for. */
const MORE: {
  id: "header" | "embed" | "import" | ContentType;
  icon: typeof Heading;
  hint: string;
}[] = [
  { id: "header", icon: Heading, hint: "Group what's under it" },
  { id: "embed", icon: MonitorPlay, hint: "YouTube, Spotify, Twitch and more" },
  { id: "image", icon: ImageIcon, hint: "One picture, with a link if you like" },
  { id: "gallery", icon: Images, hint: "Several pictures together" },
  { id: "text", icon: Type, hint: "A paragraph in your own words" },
  { id: "countdown", icon: Timer, hint: "To a release, a stream or a show" },
  { id: "faq", icon: CircleHelp, hint: "Questions people keep asking" },
  { id: "card", icon: SquareCode, hint: "Live stars or member counts" },
  { id: "divider", icon: Minus, hint: "A line or some space" },
  { id: "import", icon: Import, hint: "From Linktree or a page like it" },
];
const MORE_LABELS: Record<string, string> = {
  ...CONTENT_LABELS,
  header: "Section title",
  embed: "Video or music",
  import: "Import links",
};

/** "github.com/you" → "GitHub"; a site we don't know → its name without the ending. */
export function titleFor(url: string) {
  if (!/[^\s.]\.[a-z]{2,}/i.test(url)) return "";
  const p = platformOf(/^[a-z][\w+.-]*:/i.test(url) ? url : `https://${url}`);
  if (p.icon || p.name === "Email" || p.name === "Phone") return p.name;
  const host = hostOf(/^https?:/i.test(url) ? url : `https://${url}`).replace(/^www\./, "");
  const word = host.split(".")[0] ?? "";
  return word ? word[0].toUpperCase() + word.slice(1) : "";
}

function AddForms({ empty }: { empty: boolean }) {
  const pageId = usePageId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState<(typeof MORE)[number]["id"] | "menu" | null>(null);
  const [pending, start] = useTransition();
  const [url, setUrl] = useState("");
  /** What the person typed as a title; until then one is suggested from the address. */
  const [typed, setTyped] = useState<string | null>(null);
  const title = typed ?? titleFor(url);
  const field = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-3">
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await addLink(pageId, { title, url });
            if (!res.ok) return setErrors(res.fields ?? { url: res.error });
            setErrors({});
            toast.success("Link added.");
            // Clear only if the next link isn't being typed already.
            if (field.current?.value === url) {
              setUrl("");
              setTyped(null);
              field.current.focus();
            }
          });
        }}
      >
        <Field
          ref={field}
          label="URL"
          name="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          placeholder="Paste a link"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={errors.url}
          required
        />
        <Field
          label="Title"
          name="title"
          value={title}
          onChange={(e) => setTyped(e.target.value)}
          maxLength={LINK_TITLE_MAX}
          placeholder="My portfolio"
          error={errors.title}
          required
        />
        <div className="sm:pt-[1.625rem]">
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            <Plus className="size-4" aria-hidden />
            Add link
          </Button>
        </div>
      </form>
      <button
        type="button"
        aria-expanded={extra === "menu"}
        onClick={() => setExtra((x) => (x === "menu" ? null : "menu"))}
        className="flex min-h-9 w-fit items-center gap-1.5 rounded text-sm text-ink-300 hover:text-ink-100"
      >
        <ChevronDown
          className={cn("size-4 transition-transform", extra !== "menu" && "-rotate-90")}
          aria-hidden
        />
        {empty ? "Or start with something else" : "Add something else"}
      </button>
      {extra === "menu" ? (
        <ul className="unfold grid grid-cols-2 gap-x-2 gap-y-1 rounded-2xl bg-ink-850 p-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {MORE.map(({ id, icon: Icon, hint }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setExtra(id)}
                className="group flex h-full w-full items-start gap-3 rounded-xl p-2.5 text-left hover:bg-white/[0.05]"
              >
                <Icon
                  className="mt-0.5 size-[1.125rem] shrink-0 text-ink-300 group-hover:text-(--accent)"
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className="block text-sm text-ink-100">{MORE_LABELS[id]}</span>
                  <span className="block text-xs leading-snug text-ink-400 max-sm:sr-only">
                    {hint}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : extra ? (
        <div className="unfold rounded-2xl bg-ink-850 p-4">
          {extra === "header" ? (
            <HeaderForm
              submitLabel="Add header"
              onCancel={() => setExtra(null)}
              onSubmit={async (v) => {
                const res = await addHeader(pageId, v);
                if (res.ok) setExtra(null);
                return res;
              }}
            />
          ) : extra === "embed" ? (
            <EmbedForm onDone={() => setExtra(null)} />
          ) : extra === "import" ? (
            <ImportLinks
              onDone={(message) => {
                setExtra(null);
                if (message) toast.success(message);
              }}
            />
          ) : (
            <ContentForm type={extra} onDone={() => setExtra(null)} />
          )}
        </div>
      ) : null}
    </div>
  );
}

function EmbedForm({ onDone }: { onDone: () => void }) {
  const pageId = usePageId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        start(async () => {
          const res = await addEmbed(pageId, values);
          if (!res.ok) return setErrors(res.fields ?? { url: res.error });
          onDone();
        });
      }}
    >
      <Field
        label="Video or music link"
        hint="YouTube, Spotify, SoundCloud, Twitch, TikTok or Apple Music."
        name="url"
        inputMode="url"
        placeholder="youtube.com/watch?v=…"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.url}
        required
        autoFocus
      />
      <Field
        label="Title (optional)"
        name="title"
        maxLength={LINK_TITLE_MAX}
        placeholder="New trailer"
        error={errors.title}
      />
      <div className="flex gap-2 sm:pt-[1.625rem]">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          Add embed
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Adds a section header, or (with `initial`) renames one. */
function HeaderForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (v: { title: string }) => Promise<ActionResult>;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        const title = String(new FormData(e.currentTarget).get("title") ?? "");
        start(async () => {
          const res = await onSubmit({ title });
          setError(res.ok ? undefined : (res.fields?.title ?? res.error));
          if (res.ok) toast.success(initial === undefined ? "Header added." : "Header saved.");
        });
      }}
    >
      <Field
        label="Header text"
        name="title"
        defaultValue={initial}
        maxLength={LINK_TITLE_MAX}
        placeholder="Music"
        error={error}
        required
        autoFocus
      />
      <div className="flex gap-2 sm:pt-[1.625rem]">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const SIZE_LABELS: Record<TileSize, string> = {
  auto: "Automatic",
  small: "Small",
  wide: "Wide",
  tall: "Tall",
  large: "Large",
};

function LinkSettingsForm({
  link,
  slug,
  tiles,
  onDraft,
  onDone,
}: {
  link: EditorBlock;
  slug: string;
  /** The page's layout is made of tiles, so this link can have a size. */
  tiles: boolean;
  /** Shows the link as it is being edited in the preview. */
  onDraft: (patch: Partial<EditorBlock>) => void;
  onDone: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const touched =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      setDirty(true);
      set(v);
    };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [title, setTitle] = useState(link.title);
  const [url, setUrl] = useState(link.url);
  const [featured, setFeatured] = useState(link.featured);
  const [icon, setIcon] = useState<LinkIcon | null>(() => readLinkIcon(link.data));
  const [look, setLook] = useState<LinkLook>(() => readLinkLook(link.data));
  const [access, setAccess] = useState(() => initialAccess(link.data, slug));
  const [pending, start] = useTransition();
  const edited = touched((patch: Partial<LinkLook>) => setLook((l) => ({ ...l, ...patch })));

  const show = useRef(onDraft);
  useEffect(() => {
    show.current = onDraft;
  });
  useEffect(() => {
    show.current({
      title,
      url,
      featured,
      data: { ...link.data, ...(icon ? { icon } : {}), ...look },
    });
  }, [title, url, featured, icon, look, link.data]);

  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-6"
      onChange={() => setDirty(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (!icon) return setErrors({ icon: "Use a single emoji, or pick another icon." });
        const settings = {
          featured,
          startsAt: fromLocalInput(data.get("startsAt")),
          endsAt: fromLocalInput(data.get("endsAt")),
          icon,
          look,
        };
        start(async () => {
          const changed = title !== link.title || url !== link.url;
          const a = changed ? await updateLink(link.id, { title, url }) : ({ ok: true } as const);
          const b = a.ok ? await updateLinkSettings(link.id, settings) : a;
          const c = b.ok ? await updateLinkAccess(link.id, accessInput(access)) : b;
          if (!c.ok) {
            toast.error(c.fields ? "Check the highlighted fields." : c.error);
            return setErrors(c.fields ?? { url: c.error });
          }
          toast.success("Link saved.");
          onDone();
        });
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
        <Field
          label="Title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={LINK_TITLE_MAX}
          error={errors.title}
          required
        />
        <Field
          label="URL"
          name="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.url}
          required
        />
        <Field
          label="Small text under the title"
          value={look.note}
          onChange={(e) => edited({ note: e.target.value })}
          maxLength={NOTE_MAX}
          placeholder="Shows the site's name if you leave it empty"
          className="sm:col-span-2"
        />
      </div>
      <LinkIconPicker
        url={url}
        value={readLinkIcon(link.data)}
        onChange={touched(setIcon)}
        error={errors.icon}
      />
      <MediaUpload
        kind="im"
        label="Picture"
        hint="Shown with the link, in place of the icon."
        value={look.image}
        onChange={(image) => edited({ image })}
      />
      {tiles ? (
        <div className="grid gap-2">
          <SectionTitle>Tile size</SectionTitle>
          <Segmented
            label="Tile size"
            value={look.size}
            options={TILE_SIZES.map((value) => ({ value, label: SIZE_LABELS[value] }))}
            onChange={(size) => edited({ size })}
          />
        </div>
      ) : null}
      <Switch
        label="Feature this link"
        description="Makes it stand out from the rest."
        checked={featured}
        onChange={touched(setFeatured)}
      />
      <MoreSettings label="Schedule, protect and track">
        <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-ink-200">
            Schedule <span className="font-normal text-ink-400">(optional, your local time)</span>
          </legend>
          <Field
            label="Show from"
            name="startsAt"
            type="datetime-local"
            defaultValue={toLocalInput(link.startsAt)}
          />
          <Field
            label="Hide after"
            name="endsAt"
            type="datetime-local"
            defaultValue={toLocalInput(link.endsAt)}
            error={errors.endsAt}
          />
        </fieldset>
        <LinkAccessFields
          data={link.data}
          value={access}
          onChange={touched(setAccess)}
          errors={errors}
        />
      </MoreSettings>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || !dirty}>
          {pending ? "Saving…" : "Save link"}
        </Button>
      </div>
    </form>
  );
}

/** Small tags in the list for a link's access controls. */
function AccessBadges({ data }: { data: unknown }) {
  const a = readLinkAccess(data);
  const tags = [
    a.lock === "password" ? "Password" : a.lock === "age" ? "18+" : null,
    a.maxClicks !== null ? `${Math.min(a.clicks, a.maxClicks)}/${a.maxClicks} clicks` : null,
    a.code ? `/s/${a.code}` : null,
  ].filter(Boolean);
  return tags.map((t) => (
    <span
      key={t}
      className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-xs text-ink-300"
    >
      {t}
    </span>
  ));
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** One line describing a content block in the list. */
function summary(b: EditorBlock) {
  const d = b.data as Record<string, unknown>;
  switch (b.type) {
    case "text":
      return String(d.body ?? "").slice(0, 120);
    case "image":
      return String(d.alt || "Image") + (b.url ? ` → ${b.url}` : "");
    case "gallery":
      return count(Array.isArray(d.images) ? d.images.length : 0, "image");
    case "countdown":
      return typeof d.at === "string" ? new Date(d.at).toLocaleString() : "";
    case "divider":
      return String(d.style ?? "line");
    case "card": {
      const info = (d.info ?? {}) as { name?: string };
      return [info.name, b.url].filter(Boolean).join(" · ");
    }
    case "faq":
      return count(Array.isArray(d.items) ? d.items.length : 0, "question");
    default:
      return "";
  }
}

/** The little picture in front of a row: the link's own image or icon, or the block's kind. */
export function RowMark({ block }: { block: EditorBlock }) {
  const box =
    "grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/[0.06] text-ink-200 [&_svg]:size-[1.125rem]";
  if (block.type === "header") {
    return (
      <span className={cn(box, "bg-transparent text-ink-400")}>
        <Heading aria-hidden />
      </span>
    );
  }
  if (block.type === "embed") {
    return (
      <span className={box}>
        <MonitorPlay aria-hidden />
      </span>
    );
  }
  if (isContent(block.type)) {
    const Icon = CONTENT_ICONS[block.type];
    return (
      <span className={box}>
        <Icon aria-hidden />
      </span>
    );
  }
  const { image } = readLinkLook(block.data);
  const icon = readLinkIcon(block.data);
  const platform = platformOf(block.url);
  return (
    <span className={box}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- member uploads come from /media
        <img src={mediaUrl(image)} alt="" className="size-full object-cover" />
      ) : icon.kind === "emoji" ? (
        <span aria-hidden>{icon.value}</span>
      ) : icon.kind === "symbol" ? (
        <LinkSymbolIcon name={icon.name} />
      ) : platform.icon ? (
        <BrandIcon icon={platform.icon} />
      ) : (
        <Globe aria-hidden />
      )}
    </span>
  );
}

function SortableBlock({
  block,
  slug,
  tiles,
  editing,
  first,
  last,
  onEdit,
  onDraft,
  onToggle,
  onDelete,
  onMove,
}: {
  block: EditorBlock;
  slug: string;
  tiles: boolean;
  editing: boolean;
  first: boolean;
  last: boolean;
  onEdit: (open: boolean) => void;
  onDraft: (patch: Partial<EditorBlock>) => void;
  onToggle: () => void;
  onDelete: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id, disabled: editing });
  const isHeader = block.type === "header";
  const isEmbed = block.type === "embed";
  const content = isContent(block.type) ? block.type : null;
  const name =
    block.title ||
    (isEmbed
      ? "embedded media"
      : content
        ? `${CONTENT_LABELS[content].toLowerCase()} block`
        : "item");
  const editable = !isEmbed && !block.flagged;
  const heading =
    block.title || (isEmbed ? "Embedded media" : content ? CONTENT_LABELS[content] : "Untitled");
  const line = isHeader ? "Section title" : content ? summary(block) : block.url;
  const text = (
    <span className="min-w-0 flex-1 text-left">
      <span className="flex items-center gap-1.5 text-[0.9375rem]">
        {block.featured ? (
          <Star
            className="size-3.5 shrink-0 fill-(--accent) text-(--accent)"
            aria-label="Featured"
          />
        ) : null}
        {block.startsAt || block.endsAt ? (
          <CalendarClock className="size-3.5 shrink-0 text-signal" aria-label="Scheduled" />
        ) : null}
        <span className="truncate font-medium text-ink-100">{heading}</span>
      </span>
      {line ? <span className="block truncate text-xs text-ink-400">{line}</span> : null}
      <span className="flex flex-wrap gap-1 empty:hidden [&>*]:mt-1.5">
        {block.type === "link" ? <AccessBadges data={block.data} /> : null}
        {block.flagged ? (
          <span className="rounded-md bg-danger/15 px-2 py-0.5 text-xs text-[#ffc2c8]">
            Disabled by moderation
          </span>
        ) : null}
      </span>
    </span>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "rounded-xl border border-transparent bg-ink-900 transition-[opacity,box-shadow,border-color]",
        isHeader && !editing && "mt-3 bg-transparent first:mt-0",
        editing && "border-white/15",
        isDragging &&
          "relative z-10 border-white/15 bg-ink-800 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.8)]",
      )}
    >
      <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-0.5">
        <IconButton
          ref={setActivatorNodeRef}
          label={`Reorder ${name}`}
          className="w-7 cursor-grab touch-none active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical />
        </IconButton>
        {editable ? (
          <button
            type="button"
            id={`edit-${block.id}`}
            aria-label={`Edit ${name}`}
            aria-expanded={editing}
            onClick={() => onEdit(!editing)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-3 rounded-lg py-0.5 pr-1 hover:[&_.truncate:first-of-type]:text-white",
              !block.visible && "opacity-55",
            )}
          >
            <RowMark block={block} />
            {text}
          </button>
        ) : (
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center gap-3 py-0.5 pr-1",
              !block.visible && "opacity-55",
            )}
          >
            <RowMark block={block} />
            {text}
          </div>
        )}
        <IconButton label={block.visible ? `Hide ${name}` : `Show ${name}`} onClick={onToggle}>
          {block.visible ? <Eye /> : <EyeOff />}
        </IconButton>
        <Menu
          label={`More for ${name}`}
          className={ICON_BUTTON}
          items={[
            {
              label: "Move up",
              icon: <ArrowUp aria-hidden />,
              disabled: first,
              onSelect: () => onMove(-1),
            },
            {
              label: "Move down",
              icon: <ArrowDown aria-hidden />,
              disabled: last,
              onSelect: () => onMove(1),
            },
            {
              label: "Delete",
              icon: <Trash2 aria-hidden />,
              danger: true,
              onSelect: onDelete,
            },
          ]}
        >
          <Ellipsis aria-hidden />
        </Menu>
      </div>
      {editing ? (
        <div className="unfold border-t border-white/[0.07] p-4">
          {isHeader ? (
            <HeaderForm
              initial={block.title}
              submitLabel="Save header"
              onCancel={() => onEdit(false)}
              onSubmit={async (v) => {
                const res = await updateHeader(block.id, v);
                if (res.ok) onEdit(false);
                return res;
              }}
            />
          ) : content ? (
            <ContentForm type={content} stored={block} onDone={() => onEdit(false)} />
          ) : (
            <LinkSettingsForm
              link={block}
              slug={slug}
              tiles={tiles}
              onDraft={onDraft}
              onDone={() => onEdit(false)}
            />
          )}
        </div>
      ) : null}
    </li>
  );
}

/**
 * The page's blocks. `blocks` is owned by the parent so the live preview sees optimistic changes;
 * on failure the parent's copy is dropped and the server's version shows again.
 */
export function BlocksEditor({
  blocks,
  slug,
  tiles,
  editing,
  onEdit,
  onDraft,
  onDelete,
  onOptimistic,
  onRollback,
}: {
  blocks: EditorBlock[];
  slug: string;
  tiles: boolean;
  /** The block whose settings are open. */
  editing: string | null;
  onEdit: (id: string | null) => void;
  onDraft: (id: string, patch: Partial<EditorBlock>) => void;
  onDelete: (block: EditorBlock, name: string) => void;
  onOptimistic: (next: EditorBlock[]) => void;
  onRollback: () => void;
}) {
  const pageId = usePageId();
  const [, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const run = (next: EditorBlock[], fn: () => Promise<ActionResult>) => {
    onOptimistic(next);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error);
        onRollback();
      }
    });
  };

  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= blocks.length || from === to) return;
    const next = arrayMove(blocks, from, to);
    run(next, () =>
      reorderLinks(
        pageId,
        next.map((b) => b.id),
      ),
    );
  };

  const title = (id: unknown) => blocks.find((b) => b.id === id)?.title ?? "item";

  return (
    <section aria-labelledby="links-heading" className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <h2 id="links-heading" className="sr-only">
        Links
      </h2>
      <AddForms empty={blocks.length === 0} />

      {blocks.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 px-6 py-10 text-center text-sm text-balance text-ink-300">
          Nothing here yet. Paste your first link above: your portfolio, a stream, a shop, anything.
        </p>
      ) : (
        <DndContext
          id="links"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }: DragEndEvent) =>
            over &&
            reorder(
              blocks.findIndex((b) => b.id === active.id),
              blocks.findIndex((b) => b.id === over.id),
            )
          }
          accessibility={{
            screenReaderInstructions: {
              draggable:
                "To reorder, press space or enter on the handle, use the arrow keys to move, then press space or enter again to drop. Press escape to cancel.",
            },
            announcements: {
              onDragStart: ({ active }) => `Picked up ${title(active.id)}.`,
              onDragOver: ({ active, over }) =>
                over ? `${title(active.id)} is over ${title(over.id)}.` : undefined,
              onDragEnd: ({ active, over }) =>
                over ? `Dropped ${title(active.id)} at ${title(over.id)}.` : undefined,
              onDragCancel: ({ active }) => `Cancelled moving ${title(active.id)}.`,
            },
          }}
        >
          <SortableContext items={blocks} strategy={verticalListSortingStrategy}>
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-1.5" aria-label="Your links">
              {blocks.map((block, i) => (
                <SortableBlock
                  key={block.id}
                  block={block}
                  slug={slug}
                  tiles={tiles}
                  editing={editing === block.id}
                  first={i === 0}
                  last={i === blocks.length - 1}
                  onEdit={(open) => onEdit(open ? block.id : null)}
                  onDraft={(patch) => onDraft(block.id, patch)}
                  onToggle={() =>
                    run(
                      blocks.map((b) => (b.id === block.id ? { ...b, visible: !b.visible } : b)),
                      () => setLinkVisible(block.id, !block.visible),
                    )
                  }
                  onMove={(by) => reorder(i, i + by)}
                  onDelete={() => onDelete(block, block.title || "this block")}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}

const ICON_BUTTON =
  "grid size-9 shrink-0 place-items-center rounded-lg text-ink-400 transition-colors hover:bg-white/[0.06] hover:text-ink-100 disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-4";

function IconButton({
  label,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(ICON_BUTTON, className)}
      {...props}
    >
      {children}
    </button>
  );
}
