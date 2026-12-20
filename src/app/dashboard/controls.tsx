"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

/** A row of mutually exclusive options, announced as a radio group. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-(--radius-control) border border-white/10 bg-ink-900/60 p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-[calc(var(--radius-control)-4px)] px-3 py-1.5 text-sm text-ink-300 transition-colors hover:text-ink-100",
            o.value === value &&
              "bg-white/10 text-ink-100 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Native colour picker plus a hex field; the hex field only commits valid colours. */
export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-200">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="size-11 shrink-0 cursor-pointer rounded-(--radius-control) border border-white/10 bg-ink-900/70 p-1.5 [&::-moz-color-swatch]:rounded-md [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
        />
        <Input
          id={id}
          value={text ?? value}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="none"
          className="font-mono"
          onFocus={() => setText(value)}
          onBlur={() => setText(null)}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            if (HEX.test(v)) onChange(v.toLowerCase());
          }}
        />
      </div>
    </div>
  );
}

export function Switch({
  label,
  description,
  checked,
  onChange,
  badge,
  disabled,
}: {
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Shown after the label, like the Refract Prism tag. */
  badge?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-center justify-between gap-4 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span>
        <span className="flex items-center gap-2 text-sm font-medium text-ink-200">
          {label}
          {badge}
        </span>
        {description ? <span className="block text-sm text-ink-400">{description}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-6 w-10 shrink-0 rounded-full bg-white/10 transition-colors peer-checked:bg-(--accent) peer-focus-visible:ring-3 peer-focus-visible:ring-(--accent)/30 peer-disabled:opacity-40 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-ink-100 after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-ink-950"
      />
    </label>
  );
}

/** A compact dropdown, for lists too long to sit in a row of options. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="dropdown h-10 w-full cursor-pointer appearance-none rounded-(--radius-control) border border-white/10 bg-ink-900/60 pr-9 pl-3.5 text-sm text-ink-100 [color-scheme:dark] transition-colors hover:border-white/20 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20 focus-visible:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-400"
      />
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-medium tracking-wider text-ink-400 uppercase">{children}</h3>;
}

/** Labelled range input showing its current value. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="flex justify-between text-sm font-medium text-ink-200">
        {label}
        <span className="font-mono text-xs text-ink-400 tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-(--accent)"
      />
    </label>
  );
}
