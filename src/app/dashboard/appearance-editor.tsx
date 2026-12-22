"use client";

import Link from "next/link";
import { useState } from "react";
import { ButtonSample } from "@/components/profile/profile-links";
import type { ProfileViewData } from "@/components/profile/profile-view";
import { LAYOUT_INFO, LayoutSketch } from "@/components/profile/layout-sketch";
import { PlusTag } from "@/components/plus-tag";
import { Field as TextField } from "@/components/ui/input";
import { billing } from "@/config/billing";
import { cn } from "@/lib/cn";
import { contrast } from "@/lib/color";
import { patternSwatch } from "@/lib/pattern";
import {
  isPlusEffect,
  isPlusFont,
  listFeatures,
  plusFeaturesIn,
  type TieredEffect,
} from "@/lib/plus";
import { FONT_LABELS, FONT_VARS, HEAD_WEIGHT, swatchBackground, themeVars } from "@/lib/themes";
import {
  AVATAR_FRAMES,
  AVATAR_SHAPES,
  BIO_EFFECTS,
  BUTTON_SHADOWS,
  BUTTON_SHAPES,
  BUTTONS,
  CURSORS,
  ENTRANCES,
  FONTS,
  LAYOUTS,
  LINK_HOVERS,
  NAME_CASES,
  NAME_EFFECTS,
  NAME_SIZES,
  PARTICLES,
  PATTERNS,
  SCENES,
  SECTION_STYLES,
  SPACINGS,
  SURFACES,
  TEXT_SIZES,
  TRAILS,
  type Theme,
} from "@/lib/validation/theme";
import {
  ColorField,
  MoreSettings,
  SectionTitle,
  Segmented,
  Select,
  Slider,
  Switch,
  Tiles,
} from "./controls";
import { MediaUpload } from "./media-upload";
import { ThemeLibrary, type SavedThemeView } from "./theme-library";

export const APPEARANCE_TABS = [
  { id: "themes", label: "Themes" },
  { id: "colour", label: "Colour" },
  { id: "text", label: "Text" },
  { id: "layout", label: "Layout" },
  { id: "buttons", label: "Buttons" },
  { id: "motion", label: "Motion" },
  { id: "extras", label: "Extras" },
] as const;
export type AppearanceTab = (typeof APPEARANCE_TABS)[number]["id"];

/** Names for the choices. Ones that mean something else in another list are spelled out there. */
const LABELS: Record<string, string> = {
  sm: "Small",
  md: "Medium",
  lg: "Large",
  xl: "Huge",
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
const SCENE_LABELS: Record<(typeof SCENES)[number], string> = {
  aurora: "Aurora",
  nebula: "Nebula",
  grid: "Grid",
  dusk: "Dusk",
  none: "Plain",
};
const PATTERN_LABELS: Record<(typeof PATTERNS)[number], string> = {
  dots: "Dots",
  halftone: "Halftone",
  stripes: "Stripes",
  checker: "Checker",
  rays: "Rays",
  rings: "Rings",
  paper: "Graph paper",
  zigzag: "Zigzag",
};
const BUTTON_LABELS: Record<(typeof BUTTONS)[number], string> = {
  glass: "Glass",
  solid: "Tinted",
  outline: "Outline",
  minimal: "Line",
  fill: "Filled",
  ink: "Ink",
  raised: "Raised",
};
const SURFACE_LABELS: Record<(typeof SURFACES)[number], string> = {
  glass: "Glass",
  flat: "Flat",
  frame: "Framed",
};
const CASE_LABELS: Record<(typeof NAME_CASES)[number], string> = {
  none: "As typed",
  upper: "UPPER",
  lower: "lower",
};
const SECTION_LABELS: Record<(typeof SECTION_STYLES)[number], string> = {
  label: "Small caps",
  plain: "Plain",
  rule: "With a line",
  big: "Big",
};
const ENTRANCE_LABELS: Record<(typeof ENTRANCES)[number], string> = {
  rise: "Rise",
  cascade: "Cascade",
  focus: "Come into focus",
  slide: "Slide in",
  none: "None",
};

/** Accents that hold up on dark and light pages alike. */
const ACCENTS = [
  "#d4ff4f",
  "#ff5a36",
  "#ffb020",
  "#2fbf71",
  "#22b8cf",
  "#4c7dff",
  "#9b5cff",
  "#ff5fa2",
];

type Layout = Theme["style"]["layout"];
/** Layouts that put the page on a card, so the card's look matters. */
const HAS_CARD = new Set<Layout>(["card", "inline", "bento", "split"]);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-2">
      <SectionTitle>{label}</SectionTitle>
      {children}
    </div>
  );
}

const options = <T extends string>(values: readonly T[], labels: Record<string, string> = LABELS) =>
  values.map((value) => ({ value, label: labels[value] }));

/** The colours text can end up on, for the contrast check. */
function behindText({ mode, background: bg }: Theme) {
  if (bg.type === "solid" || bg.type === "pattern") return [bg.color];
  if (bg.type === "gradient") return [bg.from, bg.to];
  return [mode === "light" ? "#f5f4f0" : "#07080a"];
}

/** Edits a draft theme. Every change shows in the live preview straight away. */
export function AppearanceEditor({
  data,
  theme,
  saved,
  onChange,
  onEntrance,
  plus,
  tab,
  onTab,
}: {
  data: ProfileViewData;
  theme: Theme;
  saved: SavedThemeView[];
  /** `step` keeps a change its own undo step. */
  onChange: (t: Theme, how?: { step?: boolean }) => void;
  /** Plays the page's entrance in the preview. */
  onEntrance: () => void;
  /** Whether the account has Refract Prism (always true while billing is off). */
  plus: boolean;
  tab: AppearanceTab;
  onTab: (t: AppearanceTab) => void;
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
  const bg = theme.background;
  const locked = plus ? [] : plusFeaturesIn(theme);
  const name = data.displayName.trim() || data.slug;
  // Premium options stay pickable on the free plan so people can preview them.
  const opt = <K extends TieredEffect>(key: K, v: Theme["effects"][K]) => ({
    value: v,
    label: !plus && isPlusEffect(key, v) ? `${LABELS[v]} (${billing.name})` : LABELS[v],
  });
  const panel = (id: AppearanceTab) => ({
    id: `appearance-${id}`,
    role: "tabpanel",
    "aria-labelledby": `appearance-tab-${id}`,
    hidden: tab !== id,
    className: "grid grid-cols-[minmax(0,1fr)] gap-7",
  });
  const worst = style.text
    ? Math.min(...behindText(theme).map((c) => contrast(style.text!, c)))
    : null;

  const fontTiles = (kind: "body" | "head") =>
    FONTS.map((f) => ({
      value: f,
      label: FONT_LABELS[f],
      tag: !plus && isPlusFont(f) ? <PlusTag /> : null,
      sample: (
        <span
          className="self-center truncate px-2.5 text-lg leading-tight text-ink-100"
          style={{
            fontFamily: FONT_VARS[f],
            fontWeight: kind === "head" ? HEAD_WEIGHT[f] : 400,
          }}
        >
          {name}
        </span>
      ),
    }));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div
        role="tablist"
        aria-label="Appearance"
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          const at = APPEARANCE_TABS.findIndex((t) => t.id === tab);
          const next = APPEARANCE_TABS.at((at + step) % APPEARANCE_TABS.length)!;
          onTab(next.id);
          document.getElementById(`appearance-tab-${next.id}`)?.focus();
        }}
        className="-mx-4 flex [scrollbar-width:none] gap-5 overflow-x-auto border-b border-white/[0.08] px-4 sm:mx-0 sm:px-0"
      >
        {APPEARANCE_TABS.map((t) => (
          <button
            key={t.id}
            id={`appearance-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`appearance-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={(e) => {
              onTab(t.id);
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "center" });
            }}
            className={cn(
              "-mb-px h-11 shrink-0 border-b-2 text-sm outline-offset-0 transition-colors",
              tab === t.id
                ? "border-(--accent) text-ink-100"
                : "border-transparent text-ink-300 hover:text-ink-100",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {locked.length ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-(--accent)/[0.09] px-4 py-3 text-sm"
        >
          <p className="text-ink-200">
            <PlusTag className="mr-2 align-[0.1em]" />
            You&rsquo;re trying out the {listFeatures(locked)}. Only you see{" "}
            {locked.length === 1 ? "it" : "them"} for now.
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
        <ThemeLibrary
          data={data}
          theme={theme}
          saved={saved}
          plus={plus}
          onChange={(t) => onChange(t, { step: true })}
        />
      </div>

      <section {...panel("colour")}>
        <Field label="Mode">
          <Segmented
            label="Mode"
            value={theme.mode}
            options={[
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
            onChange={(mode) => set({ mode })}
          />
        </Field>

        <div className="grid gap-3">
          <ColorField
            label="Accent colour"
            value={theme.accent}
            onChange={(accent) => set({ accent })}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Accent ideas">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Use ${c}`}
                aria-pressed={theme.accent === c}
                onClick={() => set({ accent: c })}
                className={cn(
                  "size-8 rounded-full ring-offset-2 ring-offset-ink-950 transition-transform hover:scale-110",
                  theme.accent === c && "ring-2 ring-ink-100",
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-4">
          <SectionTitle>Background</SectionTitle>
          <Segmented
            label="Background type"
            value={uploadingBg ? "media" : bg.type}
            options={[
              { value: "scene", label: "Scene" },
              { value: "solid", label: "Colour" },
              { value: "gradient", label: "Gradient" },
              { value: "pattern", label: "Pattern" },
              { value: "media", label: "Image or video" },
            ]}
            onChange={(type) => {
              setUploadingBg(type === "media" && bg.type !== "media");
              if (type === "media") return;
              const light = theme.mode === "light";
              set({
                background:
                  type === "scene"
                    ? { type, scene: "aurora" }
                    : type === "solid"
                      ? { type, color: light ? "#f5f4f0" : "#0b0d10" }
                      : type === "pattern"
                        ? {
                            type,
                            pattern: "dots",
                            color: light ? "#f5f4f0" : "#0b0d10",
                            ink: light ? "#c9c5b8" : "#2a3038",
                            scale: 24,
                          }
                        : light
                          ? { type, from: "#ffe4e6", to: "#e0f2fe", angle: 135 }
                          : { type, from: "#1a0b2e", to: "#05060a", angle: 160 },
              });
            }}
          />
          {uploadingBg || bg.type === "media" ? (
            <div className="grid gap-4">
              <MediaUpload
                stills={!plus}
                kind="bg"
                label="Background file"
                hint={plus ? "An image, GIF or short muted video (MP4 or WebM)." : "An image."}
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
              {plus ? null : <PlusUpload what="GIF and video backgrounds" />}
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
          ) : bg.type === "scene" ? (
            <Tiles
              label="Scene"
              value={bg.scene}
              className="sm:grid-cols-5"
              options={SCENES.map((s) => ({
                value: s,
                label: SCENE_LABELS[s],
                sample: <SceneSwatch theme={theme} scene={s} />,
              }))}
              onChange={(scene) => set({ background: { type: "scene", scene } })}
            />
          ) : bg.type === "solid" ? (
            <ColorField
              label="Background colour"
              value={bg.color}
              onChange={(color) => set({ background: { type: "solid", color } })}
            />
          ) : bg.type === "gradient" ? (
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
              <div className="sm:col-span-2">
                <Slider
                  label="Angle"
                  value={bg.angle}
                  min={0}
                  max={360}
                  step={5}
                  unit="°"
                  onChange={(angle) => set({ background: { ...bg, angle } })}
                />
              </div>
            </div>
          ) : (
            <>
              <Tiles
                label="Pattern"
                value={bg.pattern}
                options={PATTERNS.map((p) => ({
                  value: p,
                  label: PATTERN_LABELS[p],
                  sample: <span style={patternSwatch({ ...bg, pattern: p })} />,
                }))}
                onChange={(p) => set({ background: { ...bg, pattern: p } })}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorField
                  label="Paper"
                  value={bg.color}
                  onChange={(color) => set({ background: { ...bg, color } })}
                />
                <ColorField
                  label="Print"
                  value={bg.ink}
                  onChange={(ink) => set({ background: { ...bg, ink } })}
                />
              </div>
              <Slider
                label="Pattern size"
                value={bg.scale}
                min={8}
                max={96}
                unit="px"
                onChange={(scale) => set({ background: { ...bg, scale } })}
              />
            </>
          )}
        </div>

        <div className="grid gap-3">
          <Switch
            label="Own text colour"
            description="Off, the text is picked to read well on your background."
            checked={style.text !== null}
            onChange={(on) =>
              setStyle({ text: on ? (theme.mode === "light" ? "#111418" : "#ebecee") : null })
            }
          />
          {style.text !== null ? (
            <>
              <ColorField
                label="Text colour"
                value={style.text}
                onChange={(text) => setStyle({ text })}
              />
              {worst !== null && worst < 4.5 ? (
                <p role="status" className="text-sm text-[#ffb3a3]">
                  Hard to read: the contrast with your background is {worst.toFixed(1)} to 1. Aim
                  for at least 4.5.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </section>

      <section {...panel("text")}>
        <Field label="Font">
          <Tiles
            label="Font"
            value={theme.font}
            className="grid-cols-2"
            options={fontTiles("body")}
            onChange={(font) => set({ font })}
          />
        </Field>
        <div className="grid gap-3">
          <Switch
            label="Headline font"
            description="A second font for your name and big titles."
            checked={style.heading !== null}
            onChange={(on) =>
              setStyle({ heading: on ? (theme.font === "serif" ? "grotesk" : "serif") : null })
            }
          />
          {style.heading !== null ? (
            <Tiles
              label="Headline font"
              value={style.heading}
              className="grid-cols-2"
              options={fontTiles("head")}
              onChange={(heading) => setStyle({ heading })}
            />
          ) : null}
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Name size">
            <Segmented
              label="Name size"
              value={style.nameSize}
              options={options(NAME_SIZES)}
              onChange={(nameSize) => setStyle({ nameSize })}
            />
          </Field>
          <Field label="Name letters">
            <Segmented
              label="Name letters"
              value={style.nameCase}
              options={options(NAME_CASES, CASE_LABELS)}
              onChange={(nameCase) => setStyle({ nameCase })}
            />
          </Field>
          <Field label="Text size">
            <Segmented
              label="Text size"
              value={style.textSize}
              options={options(TEXT_SIZES)}
              onChange={(textSize) => setStyle({ textSize })}
            />
          </Field>
          <Field label="Section titles">
            <Segmented
              label="Section titles"
              value={style.sections}
              options={options(SECTION_STYLES, SECTION_LABELS)}
              onChange={(sections) => setStyle({ sections })}
            />
          </Field>
        </div>
      </section>

      <section {...panel("layout")}>
        <Field label="Page layout">
          <Tiles
            label="Page layout"
            value={style.layout}
            className="grid-cols-3 sm:grid-cols-5"
            options={LAYOUTS.map((l) => ({
              value: l,
              label: LAYOUT_INFO[l].name,
              sample: (
                <span className="bg-ink-900 p-2">
                  <LayoutSketch layout={l} />
                </span>
              ),
            }))}
            onChange={(layout) => setStyle({ layout })}
          />
          <p className="text-sm text-ink-300">{LAYOUT_INFO[style.layout].hint}</p>
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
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
          <Field label="Spacing">
            <Segmented
              label="Spacing"
              value={style.spacing}
              options={options(SPACINGS)}
              onChange={(spacing) => setStyle({ spacing })}
            />
          </Field>
          <Field label="Avatar shape">
            <Segmented
              label="Avatar shape"
              value={effects.avatarShape}
              options={options(AVATAR_SHAPES)}
              onChange={(avatarShape) => setFx({ avatarShape })}
            />
          </Field>
          <Field label="Avatar frame">
            <Select
              label="Avatar frame"
              value={effects.avatarFrame}
              options={options(AVATAR_FRAMES)}
              onChange={(avatarFrame) => setFx({ avatarFrame })}
            />
          </Field>
        </div>
        <Switch
          label="Show @username"
          description="Shown under your name."
          checked={style.showUsername}
          onChange={(showUsername) => setStyle({ showUsername })}
        />
        {HAS_CARD.has(style.layout) ? (
          <Field label="Card">
            <Segmented
              label="Card"
              value={style.surface}
              options={options(SURFACES, SURFACE_LABELS)}
              onChange={(surface) => setStyle({ surface })}
            />
          </Field>
        ) : null}
        <MoreSettings label="Fine-tune corners and card">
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
        </MoreSettings>
      </section>

      <section {...panel("buttons")}>
        <Field label="Button style">
          <Tiles
            label="Button style"
            value={theme.button}
            className="grid-cols-2 sm:grid-cols-4"
            options={BUTTONS.map((b) => ({
              value: b,
              label: BUTTON_LABELS[b],
              sample: (
                <span
                  style={{ ...themeVars(theme), background: swatchBackground(theme) }}
                  className="grid min-h-20 content-center px-3 font-(family-name:--p-font) text-(--p-text)"
                >
                  <ButtonSample theme={{ ...theme, button: b }}>My link</ButtonSample>
                </span>
              ),
            }))}
            onChange={(button) => set({ button })}
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Button shape">
            <Segmented
              label="Button shape"
              value={style.buttonShape}
              options={options(BUTTON_SHAPES)}
              onChange={(buttonShape) => setStyle({ buttonShape })}
            />
          </Field>
          <Field label="Button shadow">
            <Segmented
              label="Button shadow"
              value={style.buttonShadow}
              options={options(BUTTON_SHADOWS)}
              onChange={(buttonShadow) => setStyle({ buttonShadow })}
            />
          </Field>
          <Field label="Link hover">
            <Segmented
              label="Link hover"
              value={style.linkHover}
              options={options(LINK_HOVERS)}
              onChange={(linkHover) => setStyle({ linkHover })}
            />
          </Field>
        </div>
      </section>

      <section {...panel("motion")}>
        <Switch
          label="Animations"
          description="Entrance and background motion. Visitors who prefer reduced motion never see it."
          checked={theme.motion}
          onChange={(motion) => onChange({ ...theme, motion })}
        />
        <Field label="Entrance">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Entrance"
              value={style.entrance}
              options={options(ENTRANCES, ENTRANCE_LABELS)}
              onChange={(entrance) => {
                setStyle({ entrance });
                onEntrance();
              }}
            />
            <button
              type="button"
              onClick={onEntrance}
              className="min-h-9 rounded text-sm text-ink-300 underline decoration-white/25 underline-offset-4 hover:text-ink-100"
            >
              Play again
            </button>
          </div>
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Name effect">
            <Select
              label="Name effect"
              value={effects.name}
              options={NAME_EFFECTS.map((v) => opt("name", v))}
              onChange={(name) => setFx({ name })}
            />
          </Field>
          <Field label="Bio effect">
            <Select
              label="Bio effect"
              value={effects.bio}
              options={BIO_EFFECTS.map((v) => opt("bio", v))}
              onChange={(bio) => setFx({ bio })}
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
        <p className="-mt-3 text-sm text-ink-300">
          Cursor effects only show on your live page, with a mouse. A typed bio shows one line at a
          time, so give it a few lines.
        </p>
        <div className="grid gap-5">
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
      </section>

      <div {...panel("extras")}>
        <section aria-labelledby="media-heading" className="grid gap-5">
          <div>
            <h2 id="media-heading" className="font-medium">
              Banner, music and cursor
            </h2>
            <p className="mt-1 text-sm text-ink-300">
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
          {plus ? null : <PlusUpload what="Music and your own cursor" />}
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
            <TextField
              label="Track title"
              value={theme.music.title}
              maxLength={80}
              placeholder="Artist – Song"
              onChange={(e) => set({ music: { ...theme.music!, title: e.target.value } })}
            />
          ) : null}
          <MediaUpload
            locked={!plus}
            kind="cu"
            label="Your own cursor"
            hint="A small square picture, see-through if you like. Its top left corner is the tip. It replaces the cursor picked under Motion."
            value={theme.cursor?.key ?? null}
            onChange={(key) => set({ cursor: key ? { key } : null })}
          />
        </section>
        <section
          aria-labelledby="entrance-heading"
          className="grid gap-5 border-t border-white/[0.08] pt-7"
        >
          <div>
            <h2 id="entrance-heading" className="font-medium">
              Enter screen
            </h2>
            <p className="mt-1 text-sm text-ink-300">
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
              <TextField
                label="Text"
                value={theme.enter.text}
                maxLength={40}
                placeholder="Tap to enter"
                onChange={(e) => setEnter({ text: e.target.value })}
              />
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
        </section>
      </div>
    </div>
  );
}

function SceneSwatch({ theme, scene }: { theme: Theme; scene: (typeof SCENES)[number] }) {
  const base = theme.mode === "light" ? "#f5f4f0" : "#07080a";
  const glow = (at: string, amount: number, size = "90% 90%") =>
    `radial-gradient(${size} at ${at}, color-mix(in oklab, ${theme.accent} ${amount}%, transparent), transparent 70%)`;
  const line = theme.mode === "light" ? "rgb(0 0 0 / 0.12)" : "rgb(255 255 255 / 0.12)";
  const background = {
    aurora: `${glow("20% 0%", 55)}, ${glow("90% 100%", 35)}, ${base}`,
    nebula: `${glow("70% 30%", 60, "60% 80%")}, ${glow("20% 80%", 30)}, ${base}`,
    grid: `linear-gradient(${line} 1px, transparent 1px) 0 0 / 12px 12px, linear-gradient(90deg, ${line} 1px, transparent 1px) 0 0 / 12px 12px, ${base}`,
    dusk: `linear-gradient(transparent 30%, color-mix(in oklab, ${theme.accent} 50%, transparent)), ${base}`,
    none: base,
  }[scene];
  return <span style={{ background }} />;
}

function PlusUpload({ what }: { what: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-ink-300">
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
