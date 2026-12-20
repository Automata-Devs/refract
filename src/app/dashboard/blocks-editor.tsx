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
  CalendarClock,
  CircleHelp,
  Eye,
  SquareCode,
  EyeOff,
  GripVertical,
  Heading,
  Image as ImageIcon,
  Images,
  Import,
  Minus,
  MonitorPlay,
  Pencil,
  Plus,
  Star,
  Timer,
  Trash2,
  Type,
} from "lucide-react";
import { useRef, useState, useTransition, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { UnsavedBar } from "@/components/ui/unsaved-bar";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { CONTENT_TYPES, type ContentType } from "@/lib/validation/blocks";
import { readLinkIcon, type LinkIcon } from "@/lib/link-icons";
import { readLinkAccess } from "@/lib/validation/link-access";
import { LINK_TITLE_MAX } from "@/lib/validation/profile";
import {
  addEmbed,
  addHeader,
  addLink,
  deleteLink,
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
import { Switch } from "./controls";
import { LinkIconPicker } from "./link-icon-picker";
import { ImportLinks } from "./import-links";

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

function AddForms() {
  const pageId = usePageId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState<"header" | "embed" | "import" | ContentType | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-3">
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          const formEl = e.currentTarget;
          const values = Object.fromEntries(new FormData(formEl)) as { title: string; url: string };
          start(async () => {
            const res = await addLink(pageId, values);
            if (!res.ok) return setErrors(res.fields ?? { url: res.error });
            setErrors({});
            toast.success("Link added.");
            // Clear only if the user hasn't started typing the next link meanwhile.
            const now = Object.fromEntries(new FormData(formEl));
            if (now.title === values.title && now.url === values.url) formEl.reset();
          });
        }}
      >
        <Field
          label="Title"
          name="title"
          maxLength={LINK_TITLE_MAX}
          placeholder="My portfolio"
          error={errors.title}
          required
        />
        <Field
          label="URL"
          name="url"
          inputMode="url"
          placeholder="example.com"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.url}
          required
        />
        <div className="sm:pt-[1.625rem]">
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            <Plus className="size-4" aria-hidden />
            Add link
          </Button>
        </div>
      </form>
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
        <div className="rounded-(--radius-control) border border-white/[0.08] bg-ink-900/50 p-4">
          <ImportLinks
            onDone={(message) => {
              setExtra(null);
              if (message) toast.success(message);
            }}
          />
        </div>
      ) : extra ? (
        <div className="rounded-(--radius-control) border border-white/[0.08] bg-ink-900/50 p-4">
          <ContentForm type={extra} onDone={() => setExtra(null)} />
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" onClick={() => setExtra("import")}>
            <Import className="size-4" aria-hidden />
            Import links
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setExtra("header")}>
            <Heading className="size-4" aria-hidden />
            Add section header
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setExtra("embed")}>
            <MonitorPlay className="size-4" aria-hidden />
            Add video or music
          </Button>
          {CONTENT_TYPES.map((t) => {
            const Icon = CONTENT_ICONS[t];
            return (
              <Button key={t} variant="ghost" size="sm" onClick={() => setExtra(t)}>
                <Icon className="size-4" aria-hidden />
                {CONTENT_LABELS[t]}
              </Button>
            );
          })}
        </div>
      )}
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

/** Adds a section header, or (with `initial`) renames one from the unsaved-changes bar. */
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
  const editing = initial !== undefined;
  const [title, setTitle] = useState(initial ?? "");
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        const title = String(new FormData(e.currentTarget).get("title") ?? "");
        start(async () => {
          const res = await onSubmit({ title });
          setError(res.ok ? undefined : (res.fields?.title ?? res.error));
          if (res.ok) toast.success(editing ? "Header saved." : "Header added.");
        });
      }}
    >
      <Field
        label="Header text"
        name="title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={LINK_TITLE_MAX}
        placeholder="Music"
        error={error}
        required
        autoFocus
      />
      <div className="flex gap-2 sm:pt-[1.625rem]">
        {editing ? null : (
          <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
            {submitLabel}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          {editing ? "Close" : "Cancel"}
        </Button>
      </div>
      {editing ? (
        <UnsavedBar
          spacer={false}
          dirty={title !== initial}
          saving={pending}
          onReset={() => setTitle(initial)}
          onSave={() => form.current?.requestSubmit()}
        />
      ) : null}
    </form>
  );
}

/** Remounting the form is how Reset puts every field (some keep their own state) back. */
function LinkSettingsPanel(props: { link: EditorBlock; slug: string; onDone: () => void }) {
  const [generation, setGeneration] = useState(0);
  return (
    <LinkSettingsForm key={generation} {...props} onReset={() => setGeneration((g) => g + 1)} />
  );
}

function LinkSettingsForm({
  link,
  slug,
  onDone,
  onReset,
}: {
  link: EditorBlock;
  slug: string;
  onDone: () => void;
  onReset: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const touched =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      setDirty(true);
      set(v);
    };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [featured, setFeatured] = useState(link.featured);
  const isLink = link.type === "link";
  const [url, setUrl] = useState(link.url);
  const [icon, setIcon] = useState<LinkIcon | null>(() => readLinkIcon(link.data));
  const [access, setAccess] = useState(() => initialAccess(link.data, slug));
  const [pending, start] = useTransition();
  return (
    <form
      ref={form}
      className="grid grid-cols-[minmax(0,1fr)] gap-4"
      onChange={() => setDirty(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const content = { title: String(data.get("title")), url: String(data.get("url")) };
        if (isLink && !icon)
          return setErrors({ icon: "Use a single emoji, or pick another icon." });
        const settings = {
          featured,
          startsAt: fromLocalInput(data.get("startsAt")),
          endsAt: fromLocalInput(data.get("endsAt")),
          ...(isLink && icon ? { icon } : {}),
        };
        start(async () => {
          const changed = content.title !== link.title || content.url !== link.url;
          const a = changed ? await updateLink(link.id, content) : ({ ok: true } as const);
          const b = a.ok ? await updateLinkSettings(link.id, settings) : a;
          const c = b.ok && isLink ? await updateLinkAccess(link.id, accessInput(access)) : b;
          if (!c.ok) {
            toast.error(c.fields ? "Check the highlighted fields." : c.error);
            return setErrors(c.fields ?? { url: c.error });
          }
          toast.success("Link saved.");
          onDone();
        });
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field
          label="Title"
          name="title"
          defaultValue={link.title}
          maxLength={LINK_TITLE_MAX}
          error={errors.title}
          required
        />
        <Field
          label="URL"
          name="url"
          defaultValue={link.url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.url}
          required
        />
      </div>
      {isLink ? (
        <LinkIconPicker
          url={url}
          value={readLinkIcon(link.data)}
          onChange={touched(setIcon)}
          error={errors.icon}
        />
      ) : null}
      <Switch
        label="Feature this link"
        description="Highlights it in your accent colour."
        checked={featured}
        onChange={touched(setFeatured)}
      />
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
      {isLink ? (
        <LinkAccessFields
          data={link.data}
          value={access}
          onChange={touched(setAccess)}
          errors={errors}
        />
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Close
        </Button>
      </div>
      <UnsavedBar
        spacer={false}
        dirty={dirty}
        saving={pending}
        onReset={onReset}
        onSave={() => form.current?.requestSubmit()}
      />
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
      className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[0.6875rem] text-ink-300"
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

function SortableBlock({
  block,
  slug,
  editing,
  onEdit,
  onToggle,
  onDelete,
}: {
  block: EditorBlock;
  slug: string;
  editing: boolean;
  onEdit: (open: boolean) => void;
  onToggle: () => void;
  onDelete: () => void;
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
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "rounded-(--radius-control) border border-white/[0.08] p-3 transition-[opacity,box-shadow]",
        isHeader ? "bg-transparent" : "bg-ink-900/50",
        !block.visible && "opacity-55",
        isDragging &&
          "relative z-10 bg-ink-800 opacity-100 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.7)]",
      )}
    >
      {editing ? (
        isHeader ? (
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
          <LinkSettingsPanel link={block} slug={slug} onDone={() => onEdit(false)} />
        )
      ) : (
        <div className="flex items-center gap-1.5">
          <IconButton
            ref={setActivatorNodeRef}
            label={`Reorder ${name}`}
            className="cursor-grab touch-none active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical />
          </IconButton>
          <div className="min-w-0 flex-1 px-1">
            {isHeader ? (
              <p className="truncate text-xs font-medium tracking-wider text-ink-300 uppercase">
                <Heading className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
                {block.title}
              </p>
            ) : content ? (
              <>
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {(() => {
                    const Icon = CONTENT_ICONS[content];
                    return (
                      <Icon
                        className="size-3.5 shrink-0 text-ink-400"
                        aria-label={CONTENT_LABELS[content]}
                      />
                    );
                  })()}
                  <span className="truncate">{block.title || CONTENT_LABELS[content]}</span>
                </p>
                <p className="truncate text-xs text-ink-400">{summary(block)}</p>
              </>
            ) : isEmbed ? (
              <>
                <p className="flex items-center gap-1.5 truncate font-medium">
                  <MonitorPlay className="size-3.5 shrink-0 text-ink-400" aria-label="Embed" />
                  <span className="truncate">{block.title || "Embedded media"}</span>
                </p>
                <p className="truncate font-mono text-xs text-ink-400">{block.url}</p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {block.featured ? (
                    <Star
                      className="size-3.5 shrink-0 fill-(--accent) text-(--accent)"
                      aria-label="Featured"
                    />
                  ) : null}
                  {block.startsAt || block.endsAt ? (
                    <CalendarClock
                      className="size-3.5 shrink-0 text-signal"
                      aria-label="Scheduled"
                    />
                  ) : null}
                  <span className="truncate">{block.title}</span>
                  <AccessBadges data={block.data} />
                  {block.flagged ? (
                    <span className="shrink-0 rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-[0.6875rem] text-[#ffc2c8]">
                      Disabled by moderation
                    </span>
                  ) : null}
                </p>
                <p className="truncate font-mono text-xs text-ink-400">{block.url}</p>
              </>
            )}
          </div>
          <IconButton label={block.visible ? `Hide ${name}` : `Show ${name}`} onClick={onToggle}>
            {block.visible ? <Eye /> : <EyeOff />}
          </IconButton>
          {isEmbed || block.flagged ? null : (
            <IconButton label={`Edit ${name}`} onClick={() => onEdit(true)}>
              <Pencil />
            </IconButton>
          )}
          <IconButton label={`Delete ${name}`} className="hover:text-danger" onClick={onDelete}>
            <Trash2 />
          </IconButton>
        </div>
      )}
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
  onOptimistic,
  onRollback,
}: {
  blocks: EditorBlock[];
  slug: string;
  onOptimistic: (next: EditorBlock[]) => void;
  onRollback: () => void;
}) {
  const pageId = usePageId();
  const [editing, setEditing] = useState<string | null>(null);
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

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = blocks.findIndex((b) => b.id === active.id);
    const to = blocks.findIndex((b) => b.id === over.id);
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
    <Glass as="section" aria-labelledby="links-heading" className="p-4 sm:p-5">
      <h2 id="links-heading" className="font-medium">
        Links
      </h2>
      <div className="mt-4">
        <AddForms />
      </div>

      {blocks.length === 0 ? (
        <p className="mt-6 rounded-(--radius-control) border border-dashed border-white/10 p-6 text-center text-sm text-ink-400">
          Add your first link — your portfolio, a stream, a shop, anything.
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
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
            <ol className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Your links">
              {blocks.map((block) => (
                <SortableBlock
                  key={block.id}
                  block={block}
                  slug={slug}
                  editing={editing === block.id}
                  onEdit={(open) => setEditing(open ? block.id : null)}
                  onToggle={() =>
                    run(
                      blocks.map((b) => (b.id === block.id ? { ...b, visible: !b.visible } : b)),
                      () => setLinkVisible(block.id, !block.visible),
                    )
                  }
                  onDelete={() => {
                    if (!confirm(`Delete "${block.title || "this embed"}"?`)) return;
                    run(
                      blocks.filter((b) => b.id !== block.id),
                      () => deleteLink(block.id),
                    );
                  }}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </Glass>
  );
}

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
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg text-ink-400 transition-colors hover:bg-white/[0.06] hover:text-ink-100 disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
