"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { UnsavedBar } from "@/components/ui/unsaved-bar";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import {
  DIVIDERS,
  FAQ_MAX,
  fromBlockRow,
  GALLERY_LAYOUTS,
  GALLERY_MAX,
  TEXT_BODY_MAX,
  type ContentBlock,
  type ContentType,
} from "@/lib/validation/blocks";
import { addContentBlock, updateContentBlock } from "./actions";
import { usePageId } from "./page-context";
import { Segmented } from "./controls";
import { MediaUpload } from "./media-upload";

export const CONTENT_LABELS: Record<ContentType, string> = {
  text: "Text",
  image: "Image",
  gallery: "Gallery",
  countdown: "Countdown",
  divider: "Divider",
  faq: "FAQ",
  card: "GitHub or Discord card",
};

/** A sensible starting point for each new block. */
function blank(type: ContentType): ContentBlock {
  switch (type) {
    case "text":
      return { type, title: "", body: "" };
    case "image":
      return { type, title: "", key: "", alt: "", href: "" };
    case "gallery":
      return { type, title: "", layout: "grid", images: [] };
    case "countdown":
      return { type, title: "", at: "", doneText: "" };
    case "divider":
      return { type, style: "line" };
    case "faq":
      return { type, title: "", items: [{ q: "", a: "" }] };
    case "card":
      return { type, url: "" };
  }
}

const toLocal = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function move<T>(list: T[], i: number, by: number) {
  const next = [...list];
  const [item] = next.splice(i, 1);
  next.splice(i + by, 0, item);
  return next;
}

const small =
  "grid size-8 place-items-center rounded-md text-ink-400 transition-colors hover:bg-white/5 hover:text-ink-100 disabled:opacity-40 [&_svg]:size-4";

/**
 * Adds or edits a content block. `stored` is the existing block's columns when editing; without
 * it a new block of `type` is created.
 */
type ContentFormProps = {
  type: ContentType;
  stored?: { id: string; title: string; url: string; data: Record<string, unknown> };
  onDone: () => void;
};

export function ContentForm(props: ContentFormProps) {
  // Reset remounts the form, so every field (some keep their own state) starts over.
  const [generation, setGeneration] = useState(0);
  return <BlockForm key={generation} {...props} onReset={() => setGeneration((g) => g + 1)} />;
}

function BlockForm({ type, stored, onDone, onReset }: ContentFormProps & { onReset: () => void }) {
  const pageId = usePageId();
  const [initial] = useState<ContentBlock>(
    () => (stored && fromBlockRow({ ...stored, type })) || blank(type),
  );
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (patch: Partial<ContentBlock>) =>
    setDraft((d) => ({ ...d, ...patch }) as ContentBlock);

  return (
    <form
      ref={form}
      className="grid grid-cols-[minmax(0,1fr)] gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = stored
            ? await updateContentBlock(stored.id, draft)
            : await addContentBlock(pageId, draft);
          if (!res.ok) {
            setErrors(res.fields ?? {});
            toast.error(res.fields ? "Check the highlighted fields." : res.error);
            return;
          }
          toast.success(stored ? "Block saved." : "Block added.");
          onDone();
        });
      }}
    >
      <p className="text-sm font-medium text-ink-100">
        {stored ? "Edit" : "New"} {CONTENT_LABELS[type].toLowerCase()} block
      </p>

      {draft.type === "text" ? (
        <>
          <Field
            label="Heading (optional)"
            value={draft.title}
            maxLength={80}
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
          />
          <TextareaField
            label="Text"
            value={draft.body}
            maxLength={TEXT_BODY_MAX}
            rows={5}
            onChange={(e) => set({ body: e.target.value })}
            hint="Supports **bold**, *italic*, ~~strike~~ and `code`. Leave an empty line between paragraphs."
            error={errors.body}
            required
            autoFocus
          />
        </>
      ) : null}

      {draft.type === "image" ? (
        <>
          <MediaUpload
            kind="im"
            label="Image"
            value={draft.key || null}
            onChange={(key) => set({ key: key ?? "" })}
            hint="JPEG, PNG, WebP or GIF."
          />
          {errors.key ? <p className="text-sm text-danger">{errors.key}</p> : null}
          <Field
            label="Description for screen readers"
            value={draft.alt}
            maxLength={200}
            onChange={(e) => set({ alt: e.target.value })}
            placeholder="A cat asleep on a stack of records"
            error={errors.alt}
          />
          <Field
            label="Caption (optional)"
            value={draft.title}
            maxLength={120}
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
          />
          <Field
            label="Link when tapped (optional)"
            value={draft.href}
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="example.com/shop"
            onChange={(e) => set({ href: e.target.value })}
            error={errors.href}
          />
        </>
      ) : null}

      {draft.type === "gallery" ? (
        <>
          <Field
            label="Title (optional)"
            value={draft.title}
            maxLength={80}
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
          />
          <div className="grid gap-2">
            <span className="text-sm font-medium text-ink-200">Layout</span>
            <Segmented
              label="Gallery layout"
              value={draft.layout}
              options={GALLERY_LAYOUTS.map((v) => ({
                value: v,
                label: v === "grid" ? "Grid" : "Swipe carousel",
              }))}
              onChange={(layout) => set({ layout })}
            />
          </div>
          <ul className="grid gap-3">
            {draft.images.map((im, i) => (
              <li
                key={im.key}
                className="flex items-start gap-3 rounded-xl border border-white/[0.08] p-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/media/${im.key}`}
                  alt=""
                  className="size-16 shrink-0 rounded-lg object-cover"
                />
                <Field
                  label={`Image ${i + 1} description`}
                  value={im.alt}
                  maxLength={200}
                  className="min-w-0 flex-1"
                  onChange={(e) =>
                    set({
                      images: draft.images.map((x, j) =>
                        j === i ? { ...x, alt: e.target.value } : x,
                      ),
                    })
                  }
                />
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    className={small}
                    aria-label={`Move image ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => set({ images: move(draft.images, i, -1) })}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    type="button"
                    className={small}
                    aria-label={`Move image ${i + 1} down`}
                    disabled={i === draft.images.length - 1}
                    onClick={() => set({ images: move(draft.images, i, 1) })}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    type="button"
                    className={`${small} hover:text-danger`}
                    aria-label={`Remove image ${i + 1}`}
                    onClick={() => set({ images: draft.images.filter((_, j) => j !== i) })}
                  >
                    <Trash2 />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {draft.images.length < GALLERY_MAX ? (
            <MediaUpload
              kind="im"
              label="Add an image"
              value={null}
              onChange={(key) => key && set({ images: [...draft.images, { key, alt: "" }] })}
              hint={`${draft.images.length} of ${GALLERY_MAX}.`}
            />
          ) : null}
          {errors.images ? <p className="text-sm text-danger">{errors.images}</p> : null}
        </>
      ) : null}

      {draft.type === "countdown" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <Field
            label="Counting down to"
            value={draft.title}
            maxLength={80}
            placeholder="Album release"
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
            required
            autoFocus
          />
          <Field
            label="Date and time (your local time)"
            type="datetime-local"
            value={toLocal(draft.at)}
            onChange={(e) =>
              set({ at: e.target.value ? new Date(e.target.value).toISOString() : "" })
            }
            error={errors.at}
            required
          />
          <Field
            label="Shown when it's over (optional)"
            value={draft.doneText}
            maxLength={80}
            placeholder="Out now!"
            className="sm:col-span-2"
            onChange={(e) => set({ doneText: e.target.value })}
            error={errors.doneText}
          />
        </div>
      ) : null}

      {draft.type === "divider" ? (
        <Segmented
          label="Divider style"
          value={draft.style}
          options={DIVIDERS.map((v) => ({
            value: v,
            label: { line: "Line", dots: "Dots", space: "Empty space" }[v],
          }))}
          onChange={(style) => set({ style })}
        />
      ) : null}

      {draft.type === "faq" ? (
        <>
          <Field
            label="Title (optional)"
            value={draft.title}
            maxLength={80}
            placeholder="Questions"
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
          />
          <ol className="grid gap-3">
            {draft.items.map((item, i) => {
              const update = (patch: Partial<typeof item>) =>
                set({ items: draft.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return (
                <li key={i} className="grid gap-2 rounded-xl border border-white/[0.08] p-3">
                  <div className="flex items-end gap-2">
                    <Field
                      label={`Question ${i + 1}`}
                      value={item.q}
                      maxLength={150}
                      className="min-w-0 flex-1"
                      onChange={(e) => update({ q: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      className={`${small} mb-1.5 hover:text-danger`}
                      aria-label={`Remove question ${i + 1}`}
                      disabled={draft.items.length === 1}
                      onClick={() => set({ items: draft.items.filter((_, j) => j !== i) })}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <TextareaField
                    label={`Answer ${i + 1}`}
                    value={item.a}
                    maxLength={800}
                    rows={2}
                    onChange={(e) => update({ a: e.target.value })}
                    required
                  />
                </li>
              );
            })}
          </ol>
          {draft.items.length < FAQ_MAX ? (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => set({ items: [...draft.items, { q: "", a: "" }] })}
              >
                <Plus className="size-4" aria-hidden />
                Add question
              </Button>
            </div>
          ) : null}
          {errors.items ? <p className="text-sm text-danger">{errors.items}</p> : null}
        </>
      ) : null}

      {draft.type === "card" ? (
        <Field
          label="GitHub repository or Discord invite"
          value={draft.url}
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="github.com/you/project or discord.gg/invite"
          hint="Shows live stars or member counts, refreshed every few hours."
          onChange={(e) => set({ url: e.target.value })}
          error={errors.url}
          required
          autoFocus
        />
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {stored ? "Close" : "Cancel"}
        </Button>
        {stored ? null : (
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add block"}
          </Button>
        )}
      </div>
      {stored ? (
        <UnsavedBar
          spacer={false}
          dirty={dirty}
          saving={pending}
          onReset={onReset}
          onSave={() => form.current?.requestSubmit()}
        />
      ) : null}
    </form>
  );
}
