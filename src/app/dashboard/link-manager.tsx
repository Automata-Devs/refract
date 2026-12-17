"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { LINK_TITLE_MAX } from "@/lib/validation/profile";
import { addLink, deleteLink, reorderLinks, setLinkVisible, updateLink } from "./actions";

type Link = { id: string; title: string; url: string; visible: boolean };

function LinkForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: { title: string; url: string };
  submitLabel: string;
  onSubmit: (v: { title: string; url: string }) => Promise<ActionResult>;
  onCancel?: () => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        const formEl = e.currentTarget;
        const values = Object.fromEntries(new FormData(formEl)) as { title: string; url: string };
        start(async () => {
          const res = await onSubmit(values);
          if (!res.ok) return setErrors(res.fields ?? { form: res.error });
          setErrors({});
          // Clear only if the user hasn't started typing the next link meanwhile.
          const now = Object.fromEntries(new FormData(formEl));
          if (!initial && now.title === values.title && now.url === values.url) formEl.reset();
        });
      }}
    >
      <Field
        label="Title"
        name="title"
        defaultValue={initial?.title}
        maxLength={LINK_TITLE_MAX}
        placeholder="My portfolio"
        error={errors.title}
        required
      />
      <Field
        label="URL"
        name="url"
        defaultValue={initial?.url}
        inputMode="url"
        placeholder="example.com"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.url ?? errors.form}
        required
      />
      <div className="flex gap-2 sm:pt-[1.625rem]">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {initial ? null : <Plus className="size-4" aria-hidden />}
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function LinkManager({ links, version }: { links: Link[]; version: string }) {
  return (
    <Glass as="section" aria-labelledby="links-heading" className="p-5 sm:p-6">
      <h2 id="links-heading" className="font-medium">
        Links
      </h2>
      <div className="mt-4">
        <LinkForm submitLabel="Add link" onSubmit={(v) => addLink(v)} />
      </div>
      {/* Remount only the list when server data changes, so optimistic state resets without touching the add form. */}
      <LinkList key={version} links={links} />
    </Glass>
  );
}

function LinkList({ links: serverLinks }: { links: Link[] }) {
  const [links, setLinks] = useState(serverLinks);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      setError(res.ok ? null : res.error);
      if (!res.ok) setLinks(serverLinks);
    });

  const move = (index: number, dir: -1 | 1) => {
    const next = [...links];
    const [item] = next.splice(index, 1);
    next.splice(index + dir, 0, item);
    setLinks(next);
    run(() => reorderLinks(next.map((l) => l.id)));
  };

  return (
    <>
      {error ? <Alert className="mt-4">{error}</Alert> : null}

      {links.length === 0 ? (
        <p className="mt-6 rounded-(--radius-control) border border-dashed border-white/10 p-6 text-center text-sm text-ink-400">
          Add your first link — your portfolio, a stream, a shop, anything.
        </p>
      ) : (
        <ol className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Your links">
          {links.map((link, i) => (
            <li
              key={link.id}
              className={cn(
                "rounded-(--radius-control) border border-white/[0.08] bg-ink-900/50 p-3 transition-opacity",
                !link.visible && "opacity-55",
              )}
            >
              {editing === link.id ? (
                <LinkForm
                  initial={link}
                  submitLabel="Save"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (v) => {
                    const res = await updateLink(link.id, v);
                    if (res.ok) setEditing(null);
                    return res;
                  }}
                />
              ) : (
                <div className="flex items-center gap-2">
                  <div className="flex flex-col">
                    <IconButton
                      label={`Move ${link.title} up`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      label={`Move ${link.title} down`}
                      disabled={i === links.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                  </div>
                  <div className="min-w-0 flex-1 px-1">
                    <p className="truncate font-medium">{link.title}</p>
                    <p className="truncate font-mono text-xs text-ink-500">{link.url}</p>
                  </div>
                  <IconButton
                    label={link.visible ? `Hide ${link.title}` : `Show ${link.title}`}
                    onClick={() => {
                      setLinks((ls) =>
                        ls.map((l) => (l.id === link.id ? { ...l, visible: !l.visible } : l)),
                      );
                      run(() => setLinkVisible(link.id, !link.visible));
                    }}
                  >
                    {link.visible ? <Eye /> : <EyeOff />}
                  </IconButton>
                  <IconButton label={`Edit ${link.title}`} onClick={() => setEditing(link.id)}>
                    <Pencil />
                  </IconButton>
                  <IconButton
                    label={`Delete ${link.title}`}
                    className="hover:text-danger"
                    onClick={() => {
                      if (!confirm(`Delete "${link.title}"?`)) return;
                      setLinks((ls) => ls.filter((l) => l.id !== link.id));
                      run(() => deleteLink(link.id));
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function IconButton({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid size-8 place-items-center rounded-lg text-ink-400 transition-colors hover:bg-white/[0.06] hover:text-ink-100 disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-4",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
