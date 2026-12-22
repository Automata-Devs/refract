"use client";

import { Check, Copy, Download, Pencil, Save, Shuffle, Trash2, Upload } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { themeFile, themeFileName, SAVED_THEMES_MAX } from "@/lib/theme-file";
import type { ProfileViewData } from "@/components/profile/profile-view";
import { refractions } from "@/lib/refract";
import { applyPreset, AUDIENCES, TEMPLATES, type Audience } from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";
import { onRadioKeys } from "@/components/ui/radio-keys";
import { Segmented } from "./controls";
import { MiniPage } from "@/components/profile/preview";
import {
  deleteSavedTheme,
  duplicateSavedTheme,
  importTheme,
  overwriteSavedTheme,
  renameSavedTheme,
  saveThemeAs,
} from "./theme-actions";

export type SavedThemeView = { id: string; name: string; theme: Theme };

const AUDIENCE_LABELS: Record<Audience | "all", string> = {
  all: "All",
  music: "Music",
  streaming: "Streaming",
  code: "Code",
  art: "Art",
  business: "Business",
  personal: "Personal",
};

const same = (a: Theme, b: Theme) => JSON.stringify(a) === JSON.stringify(b);

/** Stand-ins for an empty page, so a look can be judged before there's anything on it. */
const FILLER: ProfileViewData["blocks"] = ["Your first link", "Another one", "One more"].map(
  (title, i) => ({ id: `filler-${i}`, type: "link", title, url: null, featured: i === 0 }),
);

const withFiller = (data: ProfileViewData): ProfileViewData =>
  data.blocks.some((b) => b.type !== "social")
    ? data
    : { ...data, blocks: [...data.blocks, ...FILLER] };

/** The page in another look, as a button to pick it. */
function LookButton({
  data,
  theme,
  name,
  active,
  onPick,
}: {
  data: ProfileViewData;
  theme: Theme;
  name: string;
  active: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onPick}
      className="group/look grid w-full gap-2 rounded-xl text-left outline-offset-4"
    >
      <span
        className={cn(
          "block overflow-hidden rounded-xl border transition-[border-color,box-shadow,translate] duration-200 group-active/look:translate-y-px",
          active
            ? "border-(--accent) shadow-[0_0_0_1.5px_var(--accent)]"
            : "border-white/10 group-hover/look:border-white/30",
        )}
      >
        <MiniPage data={{ ...data, theme }} />
      </span>
      <span
        className={cn(
          "flex items-start justify-between gap-2 text-[0.8125rem] leading-snug",
          active ? "text-ink-100" : "text-ink-300 group-hover/look:text-ink-100",
        )}
      >
        {name}
        {active ? <Check className="mt-px size-4 shrink-0 text-(--accent)" aria-hidden /> : null}
      </span>
    </button>
  );
}

function download(name: string, theme: Theme) {
  const blob = new Blob([JSON.stringify(themeFile(name, theme), null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = themeFileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function IconButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-(--radius-control) text-ink-300 transition-colors hover:bg-white/5 hover:text-ink-100 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function SavedCard({
  data,
  item,
  current,
  onApply,
  run,
  pending,
}: {
  data: ProfileViewData;
  item: SavedThemeView;
  current: Theme;
  onApply: () => void;
  run: (fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) => void;
  pending: boolean;
}) {
  const [mode, setMode] = useState<"idle" | "rename" | "delete">("idle");
  const [name, setName] = useState(item.name);
  const active = same(current, item.theme);
  return (
    <li className="flex overflow-hidden rounded-xl border border-white/10">
      <button
        type="button"
        onClick={onApply}
        aria-label={`Apply ${item.name}`}
        aria-pressed={active}
        className={cn("block w-28 shrink-0", active && "ring-2 ring-(--accent) ring-inset")}
      >
        <MiniPage data={{ ...data, theme: item.theme }} />
      </button>
      <div className="grid min-w-0 flex-1 content-between gap-2 p-3">
        {mode === "rename" ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameSavedTheme(item.id, name), "Renamed.");
              setMode("idle");
            }}
          >
            <Input
              aria-label="Theme name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              className="h-9"
              autoFocus
            />
            <Button size="sm" type="submit" disabled={pending}>
              Save
            </Button>
          </form>
        ) : (
          <p className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            {active ? (
              <span className="flex items-center gap-1 text-xs text-(--accent)">
                <Check className="size-3.5" aria-hidden />
                In use
              </span>
            ) : null}
          </p>
        )}
        {mode === "delete" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-ink-300">Delete this theme?</span>
            <Button size="sm" variant="ghost" onClick={() => setMode("idle")}>
              Keep
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onClick={() => run(() => deleteSavedTheme(item.id), "Theme deleted.")}
            >
              Delete
            </Button>
          </div>
        ) : (
          <div className="-mx-1 flex items-center">
            <Button size="sm" variant="glass" onClick={onApply} className="mr-auto">
              Apply
            </Button>
            <IconButton
              label={`Replace ${item.name} with the current look`}
              disabled={pending || active}
              onClick={() => run(() => overwriteSavedTheme(item.id, current), "Theme updated.")}
            >
              <Save className="size-4" aria-hidden />
            </IconButton>
            <IconButton label={`Rename ${item.name}`} onClick={() => setMode("rename")}>
              <Pencil className="size-4" aria-hidden />
            </IconButton>
            <IconButton
              label={`Duplicate ${item.name}`}
              disabled={pending}
              onClick={() => run(() => duplicateSavedTheme(item.id), "Copy saved.")}
            >
              <Copy className="size-4" aria-hidden />
            </IconButton>
            <IconButton
              label={`Export ${item.name}`}
              onClick={() => download(item.name, item.theme)}
            >
              <Download className="size-4" aria-hidden />
            </IconButton>
            <IconButton label={`Delete ${item.name}`} onClick={() => setMode("delete")}>
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </div>
        )}
      </div>
    </li>
  );
}

/** Templates and new mixes of them, all shown on the member's own page. */
export function Looks({
  data,
  theme,
  plus,
  onChange,
  audience,
  onAudience,
}: {
  data: ProfileViewData;
  theme: Theme;
  plus: boolean;
  onChange: (t: Theme) => void;
  audience: Audience | "all";
  onAudience: (a: Audience | "all") => void;
}) {
  const [turn, setTurn] = useState<number | null>(null);
  const content = withFiller(data);
  const { motion, banner, cursor, music, enter } = theme;
  const mixes = useMemo(
    () =>
      turn === null
        ? []
        : refractions({ motion, banner, cursor, music, enter } as Theme, turn, {
            plus,
            photo: !!data.avatarKey,
          }),
    [turn, motion, banner, cursor, music, enter, plus, data.avatarKey],
  );
  const shown = TEMPLATES.filter((t) => audience === "all" || t.for.includes(audience));
  return (
    <>
      <div className="grid gap-4 rounded-2xl bg-ink-850 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="max-w-md">
            <h3 className="font-medium">Refract your page</h3>
            <p className="text-sm text-ink-300 max-sm:sr-only">
              New looks made from your own page, with a layout from one template and the colours of
              another.
            </p>
          </div>
          <Button size="sm" onClick={() => setTurn((t) => (t ?? -1) + 1)}>
            <Shuffle className="size-4" aria-hidden />
            {turn === null ? "Show me three" : "Three more"}
          </Button>
        </div>
        {mixes.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:gap-4" aria-label="New looks">
            {mixes.map((m, i) => (
              <li
                key={`${turn}-${m.name}`}
                className="refract-in min-w-0"
                style={{ "--i": i } as React.CSSProperties}
              >
                <LookButton
                  data={content}
                  theme={m.theme}
                  name={m.name}
                  active={same(m.theme, theme)}
                  onPick={() => onChange(m.theme)}
                />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div
        role="radiogroup"
        aria-label="Made for"
        onKeyDown={onRadioKeys}
        className="-mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {(["all", ...AUDIENCES] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={audience === c}
            tabIndex={audience === c ? 0 : -1}
            onClick={() => onAudience(c)}
            className={cn(
              "min-h-9 shrink-0 rounded-(--radius-control) px-3 text-sm transition-colors",
              audience === c
                ? "bg-ink-100 font-medium text-ink-950"
                : "bg-ink-800 text-ink-300 hover:text-ink-100",
            )}
          >
            {AUDIENCE_LABELS[c]}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 2xl:grid-cols-4">
        {shown.map((t) => (
          <li key={t.id} className="min-w-0">
            <LookButton
              data={content}
              theme={t.full}
              name={t.name}
              active={theme.preset === t.id}
              onPick={() => onChange(applyPreset(t.id, t.theme, theme))}
            />
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-400">
        Your banner, cursor picture, music, enter screen and motion setting stay as they are.
      </p>
    </>
  );
}

/** Templates, new mixes of them, the owner's saved themes, and theme files. */
export function ThemeLibrary({
  data,
  theme,
  saved,
  plus,
  onChange,
}: {
  /** The page being edited: every look is shown on it. */
  data: ProfileViewData;
  theme: Theme;
  saved: SavedThemeView[];
  plus: boolean;
  onChange: (t: Theme) => void;
}) {
  const [view, setView] = useState<"templates" | "mine">("templates");
  const [audience, setAudience] = useState<Audience | "all">("all");
  const [name, setName] = useState("");
  const setStatus = (s: { ok: boolean; text: string } | null) =>
    s && (s.ok ? toast.success(s.text) : toast.error(s.text));
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success = "Saved.") =>
    start(async () => {
      const res = await fn();
      if (res.ok && !success) return;
      setStatus(
        res.ok
          ? { ok: true, text: success }
          : { ok: false, text: res.error ?? "Something went wrong." },
      );
    });

  return (
    <section aria-labelledby="themes-heading" className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="themes-heading" className="text-lg font-medium">
          Themes
        </h2>
        <Segmented
          label="Theme source"
          value={view}
          options={[
            { value: "templates", label: "Templates" },
            { value: "mine", label: `My themes (${saved.length})` },
          ]}
          onChange={setView}
        />
      </div>

      {view === "templates" ? (
        <>
          <Looks
            data={data}
            theme={theme}
            plus={plus}
            onChange={onChange}
            audience={audience}
            onAudience={setAudience}
          />
        </>
      ) : (
        <>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const res = await saveThemeAs(name, theme);
                if (res.ok) setName("");
                return res;
              }, "Saved to My themes.");
            }}
          >
            <div className="grid min-w-48 flex-1 gap-1.5">
              <label htmlFor="theme-name" className="text-sm font-medium text-ink-200">
                Save the current look
              </label>
              <Input
                id="theme-name"
                value={name}
                maxLength={40}
                placeholder="e.g. Summer drop"
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={pending || !name.trim()}>
              Save theme
            </Button>
          </form>
          {saved.length ? (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 2xl:grid-cols-2">
              {saved.map((s) => (
                <SavedCard
                  key={s.id}
                  data={withFiller(data)}
                  item={s}
                  current={theme}
                  pending={pending}
                  run={run}
                  onApply={() => onChange(s.theme)}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-(--radius-control) border border-dashed border-white/10 p-4 text-sm text-ink-400">
              No saved themes yet. Name the current look above to keep it, up to {SAVED_THEMES_MAX}.
            </p>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
        <Button
          variant="glass"
          size="sm"
          onClick={() => download(name.trim() || "My theme", theme)}
        >
          <Download className="size-4" aria-hidden />
          Export current look
        </Button>
        <Button variant="glass" size="sm" onClick={() => file.current?.click()} disabled={pending}>
          <Upload className="size-4" aria-hidden />
          Import theme file
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Theme file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 16_000) {
              setStatus({ ok: false, text: "That file is too big to be a theme." });
              return;
            }
            run(async () => {
              const res = await importTheme(await f.text());
              if (!res.ok) return res;
              onChange(res.theme);
              const note = res.removed
                ? ` ${res.removed === 1 ? "One uploaded file was" : `${res.removed} uploaded files were`} left out because ${res.removed === 1 ? "it belongs" : "they belong"} to another account.`
                : "";
              setStatus({
                ok: true,
                text: `Imported “${res.name}”.${note}`,
              });
              return { ok: true };
            }, "");
          }}
        />
      </div>
    </section>
  );
}
