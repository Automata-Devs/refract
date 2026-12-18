"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { applyPreset, FONT_LABELS, FONT_VARS, PRESETS } from "@/lib/themes";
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
import { ColorField, SectionTitle, Segmented, Slider, Switch } from "./controls";
import { MediaUpload } from "./media-upload";

const SCENE_LABELS: Record<(typeof SCENES)[number], string> = {
  aurora: "Aurora",
  nebula: "Nebula",
  grid: "Grid",
  dusk: "Dusk",
  none: "Plain",
};

function presetBackground(t: (typeof PRESETS)[number]["theme"]) {
  const bg = t.background;
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  const base = t.mode === "light" ? "#f5f4f0" : "#07080a";
  return `radial-gradient(120% 80% at 30% 0%, color-mix(in oklab, ${t.accent} 35%, transparent), transparent 60%), ${base}`;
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
  onChange,
}: {
  theme: Theme;
  onChange: (t: Theme) => void;
}) {
  // Any manual tweak turns the theme into a custom one.
  const set = (patch: Partial<Theme>) => onChange({ ...theme, ...patch, preset: "custom" });
  const setStyle = (patch: Partial<Theme["style"]>) => set({ style: { ...theme.style, ...patch } });
  const setFx = (patch: Partial<Theme["effects"]>) =>
    set({ effects: { ...theme.effects, ...patch } });
  const { style, effects } = theme;
  const [uploadingBg, setUploadingBg] = useState(false);
  const bg = theme.background;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Glass as="section" aria-labelledby="presets-heading" className="p-5 sm:p-6">
        <h2 id="presets-heading" className="font-medium">
          Themes
        </h2>
        <p className="mt-1 text-sm text-ink-400">Start from a theme, then make it yours below.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PRESETS.map((p) => {
            const active = theme.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(applyPreset(p.id, p.theme, theme))}
                className={cn(
                  "group relative overflow-hidden rounded-(--radius-control) border text-left transition-[border-color,transform] duration-200 hover:-translate-y-0.5",
                  active ? "border-(--accent)" : "border-white/10 hover:border-white/20",
                )}
              >
                <span
                  className="flex h-20 flex-col items-center justify-center gap-1.5"
                  style={{ background: presetBackground(p.theme) }}
                >
                  <span
                    className="text-lg"
                    style={{
                      fontFamily: FONT_VARS[p.theme.font],
                      color: p.theme.mode === "light" ? "#111418" : "#ebecee",
                    }}
                  >
                    Aa
                  </span>
                  <span className="h-2 w-12 rounded-full" style={{ background: p.theme.accent }} />
                </span>
                <span className="flex items-center justify-between bg-ink-900/80 px-3 py-2 text-sm">
                  {p.name}
                  {active ? <Check className="size-4 text-(--accent)" aria-hidden /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </Glass>

      <Glass as="section" aria-labelledby="style-heading" className="grid gap-6 p-5 sm:p-6">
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
                <span className="block text-xs text-ink-400">{FONT_LABELS[f]}</span>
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
              <MediaUpload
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
            <Segmented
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

      <Glass as="section" aria-labelledby="media-heading" className="grid gap-6 p-5 sm:p-6">
        <div>
          <h2 id="media-heading" className="font-medium">
            Banner and music
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Music never plays by itself: visitors get a play button.
          </p>
        </div>
        <MediaUpload
          kind="bn"
          label="Banner"
          hint="A wide image or GIF across the top of your page."
          value={theme.banner?.key ?? null}
          onChange={(key) => set({ banner: key ? { key } : null })}
        />
        <MediaUpload
          kind="au"
          label="Music"
          hint="MP3, OGG or M4A. Only upload music you have the rights to share."
          value={theme.music?.key ?? null}
          onChange={(key) => set({ music: key ? { key, title: theme.music?.title ?? "" } : null })}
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

      <Glass as="section" aria-labelledby="layout-heading" className="grid gap-6 p-5 sm:p-6">
        <h2 id="layout-heading" className="font-medium">
          Layout
        </h2>
        <Field label="Page layout">
          <Segmented
            label="Page layout"
            value={style.layout}
            options={LAYOUTS.map((v) => ({ value: v, label: LABELS[v] }))}
            onChange={(layout) => setStyle({ layout })}
          />
        </Field>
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

      <Glass as="section" aria-labelledby="effects-heading" className="grid gap-6 p-5 sm:p-6">
        <div>
          <h2 id="effects-heading" className="font-medium">
            Effects
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Cursor effects only show on your live page, with a mouse. Visitors who prefer reduced
            motion see none of them.
          </p>
        </div>
        <Field label="Name effect">
          <Segmented
            label="Name effect"
            value={effects.name}
            options={NAME_EFFECTS.map((v) => ({ value: v, label: LABELS[v] }))}
            onChange={(name) => setFx({ name })}
          />
        </Field>
        <Field label="Particles">
          <Segmented
            label="Particles"
            value={effects.particles}
            options={PARTICLES.map((v) => ({ value: v, label: LABELS[v] }))}
            onChange={(particles) => setFx({ particles })}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Avatar shape">
            <Segmented
              label="Avatar shape"
              value={effects.avatarShape}
              options={AVATAR_SHAPES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(avatarShape) => setFx({ avatarShape })}
            />
          </Field>
          <Field label="Avatar frame">
            <Segmented
              label="Avatar frame"
              value={effects.avatarFrame}
              options={AVATAR_FRAMES.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(avatarFrame) => setFx({ avatarFrame })}
            />
          </Field>
          <Field label="Cursor">
            <Segmented
              label="Cursor"
              value={effects.cursor}
              options={CURSORS.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(cursor) => setFx({ cursor })}
            />
          </Field>
          <Field label="Cursor trail">
            <Segmented
              label="Cursor trail"
              value={effects.trail}
              options={TRAILS.map((v) => ({ value: v, label: LABELS[v] }))}
              onChange={(trail) => setFx({ trail })}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Switch
            label="3D tilt"
            description="The card leans toward the cursor."
            checked={effects.tilt}
            onChange={(tilt) => setFx({ tilt })}
          />
          <Switch
            label="Spotlight"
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
