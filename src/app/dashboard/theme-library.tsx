"use client";

import { Check, Copy, Download, Pencil, Save, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { themeFile, themeFileName, SAVED_THEMES_MAX } from "@/lib/theme-file";
import {
  applyPreset,
  FONT_VARS,
  swatchBackground,
  TEMPLATE_CATEGORIES,
  TEMPLATES,
  type TemplateCategory,
} from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";
import { Segmented } from "./controls";
import {
  deleteSavedTheme,
  duplicateSavedTheme,
  importTheme,
  overwriteSavedTheme,
  renameSavedTheme,
  saveThemeAs,
} from "./theme-actions";

export type SavedThemeView = { id: string; name: string; theme: Theme };

const CATEGORY_LABELS: Record<TemplateCategory | "all", string> = {
  all: "All",
  dark: "Dark",
  light: "Light",
  vivid: "Vivid",
  minimal: "Minimal",
  retro: "Retro",
};

const same = (a: Theme, b: Theme) => JSON.stringify(a) === JSON.stringify(b);

/** A tiny page mock-up: backdrop, avatar, name and two buttons in the theme's style. */
export function ThemeSwatch({ theme, className }: { theme: Theme; className?: string }) {
  const light = theme.mode === "light";
  const text = light ? "#111418" : "#ebecee";
  const shape =
    theme.style.buttonShape === "pill"
      ? "rounded-full"
      : theme.style.buttonShape === "square"
        ? "rounded-none"
        : "rounded-[5px]";
  const button = {
    glass: light
      ? { background: "rgb(255 255 255 / 0.8)", boxShadow: "inset 0 0 0 1px rgb(17 20 24 / 0.14)" }
      : { background: "rgb(255 255 255 / 0.12)" },
    solid: { background: theme.accent },
    outline: { boxShadow: `inset 0 0 0 1.5px ${theme.accent}` },
    minimal: { borderBottom: `1.5px solid ${theme.accent}`, borderRadius: 0 },
  }[theme.button];
  const left = theme.style.align === "left";
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-20 flex-col justify-center gap-1 px-4",
        left ? "items-start" : "items-center",
        className,
      )}
      style={{ background: swatchBackground(theme) }}
    >
      <span
        className={cn(
          "size-5 shrink-0",
          theme.effects.avatarShape === "square"
            ? "rounded-none"
            : theme.effects.avatarShape === "rounded"
              ? "rounded-md"
              : "rounded-full",
        )}
        style={{
          background: light ? "#d6d3cd" : "#2a2f36",
          boxShadow: theme.effects.avatarFrame === "none" ? undefined : `0 0 0 2px ${theme.accent}`,
        }}
      />
      <span
        className="text-xs leading-none"
        style={{ fontFamily: FONT_VARS[theme.font], color: text }}
      >
        Your name
      </span>
      {[0, 1].map((i) => (
        <span key={i} className={cn("block h-3 w-[70%] max-w-24", shape)} style={button} />
      ))}
    </span>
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
  item,
  current,
  onApply,
  run,
  pending,
}: {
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
    <li className="overflow-hidden rounded-(--radius-control) border border-white/10">
      <button
        type="button"
        onClick={onApply}
        aria-label={`Apply ${item.name}`}
        aria-pressed={active}
        className={cn("block w-full", active && "ring-2 ring-(--accent) ring-inset")}
      >
        <ThemeSwatch theme={item.theme} />
      </button>
      <div className="grid gap-2 bg-ink-900/80 p-3">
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

/** Templates, the owner's saved themes, and theme files. All of them only change the draft. */
export function ThemeLibrary({
  theme,
  saved,
  onChange,
}: {
  theme: Theme;
  saved: SavedThemeView[];
  onChange: (t: Theme) => void;
}) {
  const [view, setView] = useState<"templates" | "mine">("templates");
  const [category, setCategory] = useState<TemplateCategory | "all">("all");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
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

  const shown = TEMPLATES.filter((t) => category === "all" || t.category === category);

  return (
    <Glass as="section" aria-labelledby="themes-heading" className="grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="themes-heading" className="font-medium">
            Themes
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Start from a template or one of your own, then fine-tune it below.
          </p>
        </div>
        <Segmented
          label="Theme source"
          value={view}
          options={[
            { value: "templates", label: `Templates (${TEMPLATES.length})` },
            { value: "mine", label: `My themes (${saved.length})` },
          ]}
          onChange={(v) => {
            setView(v);
            setStatus(null);
          }}
        />
      </div>

      {view === "templates" ? (
        <>
          <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-1.5">
            {(["all", ...TEMPLATE_CATEGORIES] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={category === c}
                onClick={() => setCategory(c)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm transition-colors",
                  category === c
                    ? "border-(--accent) bg-white/[0.06] text-ink-100"
                    : "border-white/10 text-ink-300 hover:border-white/20 hover:text-ink-100",
                )}
              >
                {CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {shown.map((t) => {
              const active = theme.preset === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange(applyPreset(t.id, t.theme, theme))}
                    className={cn(
                      "group block w-full overflow-hidden rounded-(--radius-control) border text-left transition-[border-color,transform] duration-200 hover:-translate-y-0.5",
                      active ? "border-(--accent)" : "border-white/10 hover:border-white/20",
                    )}
                  >
                    <ThemeSwatch theme={t.full} />
                    <span className="flex items-center justify-between bg-ink-900/80 px-2.5 py-1.5 text-[0.8125rem]">
                      {t.name}
                      {active ? <Check className="size-4 text-(--accent)" aria-hidden /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-ink-400">
            Templates keep your banner, music, enter screen and motion setting.
          </p>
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
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {saved.map((s) => (
                <SavedCard
                  key={s.id}
                  item={s}
                  current={theme}
                  pending={pending}
                  run={run}
                  onApply={() => {
                    onChange(s.theme);
                    setStatus({
                      ok: true,
                      text: `Applied “${s.name}”. Save appearance to publish it.`,
                    });
                  }}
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
                text: `Imported “${res.name}”. Save appearance to publish it.${note}`,
              });
              return { ok: true };
            }, "");
          }}
        />
      </div>
      <p
        role="status"
        className={cn(
          "text-sm empty:hidden",
          status?.ok === false ? "text-danger" : "text-ink-300",
        )}
      >
        {status?.text}
      </p>
    </Glass>
  );
}
