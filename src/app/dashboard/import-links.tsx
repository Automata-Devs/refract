"use client";

import { ArrowLeft, Check } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { IMPORT_SOURCES, type ImportedLink } from "@/lib/link-import";
import { platformOf } from "@/lib/platforms";
import { findImportLinks, importLinks } from "./actions";
import { usePageId } from "./page-context";

type Row = ImportedLink & { keep: boolean };

const SOURCES = IMPORT_SOURCES.map((s) => s.name).join(", ");

/** Paste another link-in-bio page, pick what to keep, add it in one go. */
export function ImportLinks({ onDone }: { onDone: (message?: string) => void }) {
  const pageId = usePageId();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const kept = rows?.filter((r) => r.keep) ?? [];

  if (!rows) {
    return (
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const address = String(new FormData(e.currentTarget).get("address") ?? "");
          start(async () => {
            const res = await findImportLinks(pageId, address);
            if (!res.ok) return setError(res.error);
            setError(null);
            setRows(res.links.map((l) => ({ ...l, keep: true })));
          });
        }}
      >
        <Field
          label="Your page on another service"
          name="address"
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="linktr.ee/yourname"
          error={error ?? undefined}
          required
        />
        <p className="-mt-1 text-xs text-ink-400">
          Works with {SOURCES}. Nothing is added until you choose.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onDone()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Reading the page…" : "Find links"}
          </Button>
        </div>
      </form>
    );
  }

  const set = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs!.map((r, j) => (i === j ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-300">
          Found {rows.length} {rows.length === 1 ? "link" : "links"}. Untick what you don&apos;t
          want.
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setRows(rows.map((r) => ({ ...r, keep: kept.length !== rows.length })))}
        >
          {kept.length === rows.length ? "Untick all" : "Tick all"}
        </Button>
      </div>
      <ul aria-label="Links found" className="grid max-h-[26rem] gap-1 overflow-y-auto pr-1">
        {rows.map((r, i) => {
          const p = platformOf(r.url);
          const id = `import-${i}`;
          return (
            <li
              key={r.url}
              className={cn(
                "flex min-w-0 items-center gap-3 rounded-lg border border-white/[0.06] bg-ink-900/40 px-3 py-2 transition-opacity",
                !r.keep && "opacity-60",
              )}
            >
              <input
                id={id}
                type="checkbox"
                checked={r.keep}
                onChange={(e) => set(i, { keep: e.target.checked })}
                className="size-4 shrink-0 accent-(--accent)"
              />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                <span className="block truncate text-sm text-ink-100">{r.title}</span>
                <span className="block truncate font-mono text-[0.6875rem] text-ink-400">
                  {r.url.replace(/^https?:\/\/(www\.)?/, "").replace(/^mailto:|^tel:/, "")}
                </span>
              </label>
              {p.icon ? (
                <label className="flex shrink-0 items-center gap-1.5 text-xs text-ink-300">
                  <BrandIcon icon={p.icon} className="size-3.5" />
                  <span className="sr-only">Add {r.title} as</span>
                  <select
                    value={r.kind}
                    onChange={(e) => set(i, { kind: e.target.value as Row["kind"] })}
                    className="rounded-md border border-white/10 bg-ink-900 px-1.5 py-1 text-xs text-ink-200"
                  >
                    <option value="link">Button</option>
                    <option value="social">Icon</option>
                  </select>
                </label>
              ) : null}
            </li>
          );
        })}
      </ul>
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => setRows(null)}>
          <ArrowLeft className="size-4" aria-hidden />
          Another page
        </Button>
        <Button
          disabled={pending || !kept.length}
          onClick={() =>
            start(async () => {
              const res = await importLinks(
                pageId,
                kept.map((r) => ({ kind: r.kind, title: r.title, url: r.url })),
              );
              if (!res.ok) return setError(res.error);
              onDone(res.message);
            })
          }
        >
          <Check className="size-4" aria-hidden />
          {pending ? "Adding…" : `Add ${kept.length}`}
        </Button>
      </div>
    </div>
  );
}
