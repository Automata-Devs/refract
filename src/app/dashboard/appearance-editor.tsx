"use client";

import { Check } from "lucide-react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { FONT_LABELS, FONT_VARS, PRESETS } from "@/lib/themes";
import { BUTTONS, FONTS, SCENES, type Theme } from "@/lib/validation/theme";
import { ColorField, SectionTitle, Segmented, Switch } from "./controls";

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
                onClick={() => onChange({ ...p.theme, preset: p.id, motion: theme.motion })}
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
            value={bg.type}
            options={[
              { value: "scene", label: "Scene" },
              { value: "solid", label: "Colour" },
              { value: "gradient", label: "Gradient" },
            ]}
            onChange={(type) =>
              set({
                background:
                  type === "scene"
                    ? { type, scene: "aurora" }
                    : type === "solid"
                      ? { type, color: theme.mode === "light" ? "#f5f4f0" : "#0b0d10" }
                      : theme.mode === "light"
                        ? { type, from: "#ffe4e6", to: "#e0f2fe", angle: 135 }
                        : { type, from: "#1a0b2e", to: "#05060a", angle: 160 },
              })
            }
          />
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
