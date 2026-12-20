"use client";

import { useState } from "react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { FONT_LABELS, FONT_VARS } from "@/lib/themes";
import {
  AVATAR_FRAMES,
  AVATAR_SHAPES,
  BUTTON_SHADOWS,
  BUTTON_SHAPES,
  BUTTONS,
  CURSORS,
  FONTS,
  LAYOUTS,
  LINK_HOVERS,
  NAME_EFFECTS,
  PARTICLES,
  SCENES,
  SPACINGS,
  TEXT_SIZES,
  TRAILS,
  type Theme,
} from "@/lib/validation/theme";
import { ColorField, SectionTitle, Segmented, Select, Slider, Switch } from "./controls";
import { MediaUpload } from "./media-upload";
import Link from "next/link";
import { PlusTag } from "@/components/plus-tag";
import { billing } from "@/config/billing";
import { isPlusEffect, isPlusFont, listFeatures, plusFeaturesIn } from "@/lib/plus";
import { ThemeLibrary, type SavedThemeView } from "./theme-library";
import { LAYOUT_INFO, LayoutSketch } from "@/components/profile/layout-sketch";

const SCENE_LABELS: Record<(typeof SCENES)[number], string> = {
  aurora: "Aurora",
  nebula: "Nebula",
  grid: "Grid",
  dusk: "Dusk",
  none: "Plain",
};

const TABS = [
  { id: "themes", label: "Themes" },
  { id: "style", label: "Style" },
  { id: "layout", label: "Layout" },
  { id: "effects", label: "Effects" },
  { id: "extras", label: "Media & entry" },
] as const;

function LayoutPicker({
  value,
  onChange,
}: {
  value: Theme["style"]["layout"];
  onChange: (v: Theme["style"]["layout"]) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Page layout"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      {LAYOUTS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={value === l}
          onClick={() => onChange(l)}
          className={cn(
            "grid gap-2 rounded-(--radius-control) border p-2.5 text-left transition-colors",
            value === l
              ? "border-(--accent) bg-(--accent)/[0.06]"
              : "border-white/10 hover:border-white/20 hover:bg-white/[0.03]",
          )}
        >
          <span className="rounded-lg bg-ink-950/60 p-1.5">
            <LayoutSketch layout={l} />
          </span>
          <span>
            <span className="block text-sm text-ink-100">{LAYOUT_INFO[l].name}</span>
            <span className="block text-xs text-ink-300">{LAYOUT_INFO[l].hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

const LABELS: Record<string, string> = {
  card: "Card",
  full: "Open",
  split: "Split",
  minimal: "Minimal",
  sm: "Small",
  md: "Medium",
  lg: "Large",
  compact: "Compact",
  normal: "Normal",
  relaxed: "Relaxed",
  rounded: "Rounded",
  pill: "Pill",
  square: "Square",
  none: "None",
  soft: "Soft",
  glow: "Glow",
  hard: "Hard",
  lift: "Lift",
  shine: "Shine",
  default: "Default",
  dot: "Dot",
  ring: "Ring",
  crosshair: "Crosshair",
  sparkle: "Sparkle",
  comet: "Comet",
  bubbles: "Bubbles",
  hearts: "Hearts",
  typewriter: "Typewriter",
  glitch: "Glitch",
  gradient: "Gradient",
  wave: "Wave",
  snow: "Snow",
  rain: "Rain",
  stars: "Stars",
  sparkles: "Sparkles",
  fireflies: "Fireflies",
  petals: "Petals",
  circle: "Circle",
  hexagon: "Hexagon",
  accent: "Accent",
  pulse: "Pulse",
  dashed: "Spinning",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <SectionTitle>{label}</SectionTitle>
      {children}
    </div>
  );
}

/** Edits a draft theme. Every change is reflected in the live preview; nothing saves until asked. */
export function AppearanceEditor({
  theme,
  saved,
  onChange,
  plus,
}: {
  theme: Theme;
  saved: SavedThemeView[];
  onChange: (t: Theme) => void;
  /** Whether the account has Refract Prism (always true while billing is off). */
  plus: boolean;
}) {
  // Any manual tweak turns the theme into a custom one.
  const set = (patch: Partial<Theme>) => onChange({ ...theme, ...patch, preset: "custom" });
  const setStyle = (patch: Partial<Theme["style"]>) => set({ style: { ...theme.style, ...patch } });
  const setFx = (patch: Partial<Theme["effects"]>) =>
    set({ effects: { ...theme.effects, ...patch } });
  // Not part of a look: keeps the template selected.
  const setEnter = (patch: Partial<Theme["enter"]>) =>
    onChange({ ...theme, enter: { ...theme.enter, ...patch } });
  const { style, effects } = theme;
  const [uploadingBg, setUploadingBg] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("themes");
  const bg = theme.background;
  const locked = plus ? [] : plusFeaturesIn(theme);
  // Premium options stay pickable on the free plan so people can preview them.
  const opt = <K extends "name" | "particles" | "cursor" | "trail">(
    key: K,
    v: Theme["effects"][K],
  ) => ({
    value: v,
    label: !plus && isPlusEffect(key, v) ? `${LABELS[v]} · ${billing.name}` : LABELS[v],
  });
  const panel = (id: (typeof TABS)[number]["id"]) => ({
    id: `appearance-${id}`,
    role: "tabpanel",
    "aria-labelledby": `appearance-tab-${id}`,
    hidden: tab !== id,
  });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div
        role="tablist"
        aria-label="Appearance"
        className="sticky top-14 z-10 -mx-1 flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-ink-900/90 p-1 backdrop-blur-xl lg:top-3"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`appearance-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`appearance-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cn(
              "h-8 shrink-0 rounded-lg px-3 text-[0.8125rem] text-ink-300 transition-colors hover:text-ink-100",
              tab === t.id &&
                "bg-white/10 text-ink-100 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {locked.length ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--accent)/30 bg-(--accent)/[0.07] px-4 py-3 text-sm"
        >
          <p className="text-ink-200">
            <PlusTag className="mr-2 align-[0.1em]" />
            You&rsquo;re previewing the {listFeatures(locked)}. Free pages are saved without{" "}
            {locked.length === 1 ? "it" : "them"}.
          </p>
          <Link
            href="/dashboard/billing"
            className="shrink-0 font-medium text-(--accent) underline-offset-4 hover:underline"
          >
            Get {billing.name}
          </Link>
        </div>
      ) : null}
      <div {...panel("themes")}>
        <ThemeLibrary theme={theme} saved={saved} onChange={onChange} />
      </div>

      <Glass
        as="section"
        {...panel("style")}
        aria-labelledby="style-heading"
        className="grid gap-5 p-4 sm:p-5"
      >
        <h2 id="style-heading" className="font-medium">
          Style
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <SectionTitle>Mode</SectionTitle>
            <Segmented
              label="Mode"
              value={theme.mode}
              options={[
                { value: "dark", label: "Dark" },
                { value: "light", label: "Light" },
              ]}
              onChange={(mode) => set({ mode })}
            />
          </div>
          <ColorField
            label="Accent colour"
            value={theme.accent}
            onChange={(accent) => set({ accent })}
          />
        </div>

        <div className="grid gap-2">
          <SectionTitle>Font</SectionTitle>
          <div
            className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            role="radiogroup"
            aria-label="Font"
          >
            {FONTS.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={theme.font === f}
                onClick={() => set({ font: f })}
                className={cn(
                  "rounded-(--radius-control) border px-3 py-2.5 text-left transition-colors",
                  theme.font === f
                    ? "border-(--accent) bg-white/[0.06]"
                    : "border-white/10 hover:border-white/20",
                )}
              >
                <span className="block text-lg leading-tight" style={{ fontFamily: FONT_VARS[f] }}>
                  Aa
                </span>
                <span className="flex items-center justify-between gap-1 text-xs text-ink-400">
                  {FONT_LABELS[f]}
                  {!plus && isPlusFont(f) ? <PlusTag /> : null}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3">
          <SectionTitle>Background</SectionTitle>
          <Segmented
            label="Background type"
            value={uploadingBg ? "media" : bg.type}
            options={[
              { value: "scene", label: "Scene" },
              { value: "solid", label: "Colour" },
              { value: "gradient", label: "Gradient" },
              { value: "media", label: "Image or video" },
            ]}
            onChange={(type) => {
              setUploadingBg(type === "media" && bg.type !== "media");
              if (type === "media") return;
              set({
                background:
                  type === "scene"
                    ? { type, scene: "aurora" }
                    : type === "solid"
                      ? { type, color: theme.mode === "light" ? "#f5f4f0" : "#0b0d10" }
                      : theme.mode === "light"
                        ? { type, from: "#ffe4e6", to: "#e0f2fe", angle: 135 }
                        : { type, from: "#1a0b2e", to: "#05060a", angle: 160 },
              });
            }}
          />
          {uploadingBg || bg.type === "media" ? (
            <div className="grid gap-4">
              {plus ? null : <PlusUpload what="Uploaded backgrounds" />}
              <MediaUpload
                locked={!plus}
                kind="bg"
                label="Background file"
                hint="An image, GIF or short muted video (MP4 or WebM)."
                value={bg.type === "media" ? bg.key : null}
                onChange={(key) => {
                  setUploadingBg(!key);
                  set({
                    background: key
                      ? {
                          type: "media",
                          key,
                          dim: bg.type === "media" ? bg.dim : 35,
                          blur: bg.type === "media" ? bg.blur : 0,
                        }
                      : { type: "scene", scene: "aurora" },
                  });
                }}
              />
              {bg.type === "media" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Slider
                    label="Darken"
                    value={bg.dim}
                    min={0}
                    max={90}
                    step={5}
                    unit="%"
                    onChange={(dim) => set({ background: { ...bg, dim } })}
                  />
                  <Slider
                    label="Blur"
                    value={bg.blur}
                    min={0}
                    max={24}
                    unit="px"
                    onChange={(blur) => set({ background: { ...bg, blur } })}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {bg.type === "scene" ? (
            <Select
              label="Scene"
              value={bg.scene}
              options={SCENES.map((s) => ({ value: s, label: SCENE_LABELS[s] }))}
              onChange={(scene) => set({ background: { type: "scene", scene } })}
            />
          ) : null}
          {bg.type === "solid" ? (
            <ColorField
              label="Background colour"
              value={bg.color}
              onChange={(color) => set({ background: { type: "solid", color } })}
            />
          ) : null}
          {bg.type === "gradient" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField
                label="From"
                value={bg.from}
                onChange={(from) => set({ background: { ...bg, from } })}
              />
              <ColorField
                label="To"
                value={bg.to}
                onChange={(to) => set({ background: { ...bg, to } })}
              />
              <label className="grid gap-1.5 sm:col-span-2">
                <span className="text-sm font-medium text-ink-200">Angle: {bg.angle}°</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={bg.angle}
                  onChange={(e) => set({ background: { ...bg, angle: Number(e.target.value) } })}
                  className="accent-(--accent)"
                />
              </label>
            </div>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <SectionTitle>Buttons</SectionTitle>
          <Segmented
            label="Button style"
            value={theme.button}
            options={BUTTONS.map((b) => ({ value: b, label: b[0].toUpperCase() + b.slice(1) }))}
            onChange={(button) => set({ button })}
          />
        </div>
      </Glass>

      <Glass
        as="section"
        {...panel("layout")}
        aria-labelledby="layout-heading"
        className="grid gap-5 p-4 sm:p-5"
      >
        <h2 id="layout-heading" className="font-medium">
          Layout
        </h2>
        <div className="grid gap-2">
          <SectionTitle>Page layout</SectionTitle>
          <LayoutPicker value={style.layout} onChange={(layout) => setStyle({ layout })} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Alignment">
            <Segmented
              label="Alignment"
              value={style.align}
              options={[
                { value: "center", label: "Centre" },
                { value: "left", label: "Left" },
              ]}
              onChange={(align) => setStyle({ align })}
            />
          </Field>
          <Field label="Text size">
            <Segmented
              label="Text size"
              value={style.textSize}
              options={TEXT_SIZES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(textSize) => setStyle({ textSize })}
            />
          </Field>
          <Field label="Spacing">
            <Segmented
              label="Spacing"
              value={style.spacing}
              options={SPACINGS.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(spacing) => setStyle({ spacing })}
            />
          </Field>
          <Field label="Button shape">
            <Segmented
              label="Button shape"
              value={style.buttonShape}
              options={BUTTON_SHAPES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(buttonShape) => setStyle({ buttonShape })}
            />
          </Field>
          <Field label="Button shadow">
            <Segmented
              label="Button shadow"
              value={style.buttonShadow}
              options={BUTTON_SHADOWS.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(buttonShadow) => setStyle({ buttonShadow })}
            />
          </Field>
          <Field label="Link hover">
            <Segmented
              label="Link hover"
              value={style.linkHover}
              options={LINK_HOVERS.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(linkHover) => setStyle({ linkHover })}
            />
          </Field>
          <Slider
            label="Corner radius"
            value={style.radius}
            min={0}
            max={32}
            unit="px"
            onChange={(radius) => setStyle({ radius })}
          />
          <Slider
            label="Card opacity"
            value={style.cardOpacity}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(cardOpacity) => setStyle({ cardOpacity })}
          />
          <Slider
            label="Glass blur"
            value={style.blur}
            min={0}
            max={40}
            unit="px"
            onChange={(blur) => setStyle({ blur })}
          />
        </div>
        <Switch
          label="Show @username"
          description="Shown under your name."
          checked={style.showUsername}
          onChange={(showUsername) => setStyle({ showUsername })}
        />
      </Glass>

      <div {...panel("extras")} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Glass as="section" aria-labelledby="media-heading" className="grid gap-5 p-4 sm:p-5">
          <div>
            <h2 id="media-heading" className="font-medium">
              Banner and music
            </h2>
            <p className="mt-1 text-sm text-ink-400">
              Music never plays by itself: visitors get a play button.
            </p>
          </div>
          {plus ? null : <PlusUpload what="Banners and music" />}
          <MediaUpload
            locked={!plus}
            kind="bn"
            label="Banner"
            hint="A wide image or GIF across the top of your page."
            value={theme.banner?.key ?? null}
            onChange={(key) => set({ banner: key ? { key } : null })}
          />
          <MediaUpload
            locked={!plus}
            kind="au"
            label="Music"
            hint="MP3, OGG or M4A. Only upload music you have the rights to share."
            value={theme.music?.key ?? null}
            onChange={(key) =>
              set({ music: key ? { key, title: theme.music?.title ?? "" } : null })
            }
          />
          {theme.music ? (
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-ink-200">Track title</span>
              <input
                value={theme.music.title}
                maxLength={80}
                onChange={(e) => set({ music: { ...theme.music!, title: e.target.value } })}
                placeholder="Artist – Song"
                className="h-11 rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3.5 text-[0.9375rem] text-ink-100 outline-none placeholder:text-ink-400 focus-visible:border-(--accent)"
              />
            </label>
          ) : null}
        </Glass>
        <Glass as="section" aria-labelledby="entrance-heading" className="grid gap-5 p-4 sm:p-5">
          <div>
            <h2 id="entrance-heading" className="font-medium">
              Enter screen
            </h2>
            <p className="mt-1 text-sm text-ink-400">
              A blurred screen in front of your page that visitors tap to come in. Shown on your
              live page only.
            </p>
          </div>
          <Switch
            label="Show an enter screen"
            checked={theme.enter.enabled}
            onChange={(enabled) => setEnter({ enabled })}
          />
          {theme.enter.enabled ? (
            <>
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-ink-200">Text</span>
                <input
                  value={theme.enter.text}
                  maxLength={40}
                  placeholder="Tap to enter"
                  onChange={(e) => setEnter({ text: e.target.value })}
                  className="h-11 rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3.5 text-[0.9375rem] text-ink-100 outline-none placeholder:text-ink-400 focus-visible:border-(--accent)"
                />
              </label>
              {theme.music ? (
                <Switch
                  label="Start the music on enter"
                  description="Tapping in counts as pressing play."
                  checked={theme.enter.music}
                  onChange={(music) => setEnter({ music })}
                />
              ) : null}
            </>
          ) : null}
        </Glass>
      </div>

      <Glass
        as="section"
        {...panel("effects")}
        aria-labelledby="effects-heading"
        className="grid gap-5 p-4 sm:p-5"
      >
        <div>
          <h2 id="effects-heading" className="font-medium">
            Effects
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Cursor effects only show on your live page, with a mouse. Visitors who prefer reduced
            motion see none of them.
          </p>
        </div>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Field label="Name effect">
            <Select
              label="Name effect"
              value={effects.name}
              options={NAME_EFFECTS.map((v) => opt("name", v))}
              onChange={(name) => setFx({ name })}
            />
          </Field>
          <Field label="Particles">
            <Select
              label="Particles"
              value={effects.particles}
              options={PARTICLES.map((v) => opt("particles", v))}
              onChange={(particles) => setFx({ particles })}
            />
          </Field>
          <Field label="Avatar shape">
            <Select
              label="Avatar shape"
              value={effects.avatarShape}
              options={AVATAR_SHAPES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(avatarShape) => setFx({ avatarShape })}
            />
          </Field>
          <Field label="Avatar frame">
            <Select
              label="Avatar frame"
              value={effects.avatarFrame}
              options={AVATAR_FRAMES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(avatarFrame) => setFx({ avatarFrame })}
            />
          </Field>
          <Field label="Cursor">
            <Select
              label="Cursor"
              value={effects.cursor}
              options={CURSORS.map((v) => opt("cursor", v))}
              onChange={(cursor) => setFx({ cursor })}
            />
          </Field>
          <Field label="Cursor trail">
            <Select
              label="Cursor trail"
              value={effects.trail}
              options={TRAILS.map((v) => opt("trail", v))}
              onChange={(trail) => setFx({ trail })}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Switch
            label="3D tilt"
            badge={plus ? null : <PlusTag />}
            description="The card leans toward the cursor."
            checked={effects.tilt}
            onChange={(tilt) => setFx({ tilt })}
          />
          <Switch
            label="Spotlight"
            badge={plus ? null : <PlusTag />}
            description="A soft light follows the cursor across the card."
            checked={effects.spotlight}
            onChange={(spotlight) => setFx({ spotlight })}
          />
        </div>
        <Switch
          label="Animations"
          description="Entrance and background motion. Visitors who prefer reduced motion never see it."
          checked={theme.motion}
          onChange={(motion) => onChange({ ...theme, motion })}
        />
      </Glass>
    </div>
  );
}

function PlusUpload({ what }: { what: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-ink-400">
      <PlusTag />
      {what} are part of {billing.name}.
      <Link
        href="/dashboard/billing"
        className="text-ink-200 underline decoration-white/30 underline-offset-4 hover:decoration-current"
      >
        Get {billing.name}
      </Link>
    </p>
  );
}
