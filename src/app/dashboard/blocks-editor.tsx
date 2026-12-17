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
  Eye,
  EyeOff,
  GripVertical,
  Heading,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useState, useTransition, type ComponentProps } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { LINK_TITLE_MAX } from "@/lib/validation/profile";
import {
  addHeader,
  addLink,
  deleteLink,
  reorderLinks,
  setLinkVisible,
  updateHeader,
  updateLink,
  updateLinkSettings,
} from "./actions";
import { Switch } from "./controls";

export type EditorBlock = {
  id: string;
  type: "link" | "header";
  title: string;
  url: string;
  visible: boolean;
  featured: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

/** ISO → value for <input type="datetime-local"> in the visitor's own time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const fromLocalInput = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v ? new Date(v).toISOString() : null;

function AddForms() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [headerOpen, setHeaderOpen] = useState(false);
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
            const res = await addLink(values);
            if (!res.ok) return setErrors(res.fields ?? { url: res.error });
            setErrors({});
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
      {headerOpen ? (
        <HeaderForm
          submitLabel="Add header"
          onCancel={() => setHeaderOpen(false)}
          onSubmit={async (v) => {
            const res = await addHeader(v);
            if (res.ok) setHeaderOpen(false);
            return res;
          }}
        />
      ) : (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setHeaderOpen(true)}>
            <Heading className="size-4" aria-hidden />
            Add section header
          </Button>
        </div>
      )}
    </div>
  );
}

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

function LinkSettingsForm({ link, onDone }: { link: EditorBlock; onDone: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [featured, setFeatured] = useState(link.featured);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const content = { title: String(data.get("title")), url: String(data.get("url")) };
        const settings = {
          featured,
          startsAt: fromLocalInput(data.get("startsAt")),
          endsAt: fromLocalInput(data.get("endsAt")),
        };
        start(async () => {
          const changed = content.title !== link.title || content.url !== link.url;
          const a = changed ? await updateLink(link.id, content) : ({ ok: true } as const);
          const b = a.ok ? await updateLinkSettings(link.id, settings) : a;
          if (!b.ok) return setErrors(b.fields ?? { url: b.error });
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
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.url}
          required
        />
      </div>
      <Switch
        label="Feature this link"
        description="Highlights it in your accent colour."
        checked={featured}
        onChange={setFeatured}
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
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

function SortableBlock({
  block,
  editing,
  onEdit,
  onToggle,
  onDelete,
}: {
  block: EditorBlock;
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
            submitLabel="Save"
            onCancel={() => onEdit(false)}
            onSubmit={async (v) => {
              const res = await updateHeader(block.id, v);
              if (res.ok) onEdit(false);
              return res;
            }}
          />
        ) : (
          <LinkSettingsForm link={block} onDone={() => onEdit(false)} />
        )
      ) : (
        <div className="flex items-center gap-1.5">
          <IconButton
            ref={setActivatorNodeRef}
            label={`Reorder ${block.title}`}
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
                </p>
                <p className="truncate font-mono text-xs text-ink-500">{block.url}</p>
              </>
            )}
          </div>
          <IconButton
            label={block.visible ? `Hide ${block.title}` : `Show ${block.title}`}
            onClick={onToggle}
          >
            {block.visible ? <Eye /> : <EyeOff />}
          </IconButton>
          <IconButton label={`Edit ${block.title}`} onClick={() => onEdit(true)}>
            <Pencil />
          </IconButton>
          <IconButton
            label={`Delete ${block.title}`}
            className="hover:text-danger"
            onClick={onDelete}
          >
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
  onOptimistic,
  onRollback,
}: {
  blocks: EditorBlock[];
  onOptimistic: (next: EditorBlock[]) => void;
  onRollback: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const run = (next: EditorBlock[], fn: () => Promise<ActionResult>) => {
    onOptimistic(next);
    start(async () => {
      const res = await fn();
      setError(res.ok ? null : res.error);
      if (!res.ok) onRollback();
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = blocks.findIndex((b) => b.id === active.id);
    const to = blocks.findIndex((b) => b.id === over.id);
    const next = arrayMove(blocks, from, to);
    run(next, () => reorderLinks(next.map((b) => b.id)));
  };

  const title = (id: unknown) => blocks.find((b) => b.id === id)?.title ?? "item";

  return (
    <Glass as="section" aria-labelledby="links-heading" className="p-5 sm:p-6">
      <h2 id="links-heading" className="font-medium">
        Links
      </h2>
      <div className="mt-4">
        <AddForms />
      </div>
      {error ? <Alert className="mt-4">{error}</Alert> : null}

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
                  editing={editing === block.id}
                  onEdit={(open) => setEditing(open ? block.id : null)}
                  onToggle={() =>
                    run(
                      blocks.map((b) => (b.id === block.id ? { ...b, visible: !b.visible } : b)),
                      () => setLinkVisible(block.id, !block.visible),
                    )
                  }
                  onDelete={() => {
                    if (!confirm(`Delete "${block.title}"?`)) return;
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
