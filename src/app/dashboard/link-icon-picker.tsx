"use client";

import { Globe } from "lucide-react";
import { useState } from "react";
import { LinkSymbolIcon, SYMBOL_LABELS } from "@/components/profile/link-symbol";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { isEmoji, LINK_SYMBOLS, type LinkIcon, type LinkSymbol } from "@/lib/link-icons";
import { platformOf } from "@/lib/platforms";
import { Segmented } from "./controls";

type Kind = LinkIcon["kind"];

const KINDS: { value: Kind; label: string }[] = [
  { value: "auto", label: "Automatic" },
  { value: "symbol", label: "Symbol" },
  { value: "emoji", label: "Emoji" },
  { value: "none", label: "None" },
];

/** Picks what sits in front of a link's title. Reports `null` while the emoji is invalid. */
export function LinkIconPicker({
  url,
  value,
  onChange,
  error,
}: {
  url: string;
  value: LinkIcon;
  onChange: (icon: LinkIcon | null) => void;
  error?: string;
}) {
  const [symbol, setSymbol] = useState<LinkSymbol>(
    value.kind === "symbol" ? value.name : "sparkles",
  );
  const [emoji, setEmoji] = useState(value.kind === "emoji" ? value.value : "");
  const platform = platformOf(url);
  const emojiOk = isEmoji(emoji.trim());

  const pick = (kind: Kind, next?: { symbol?: LinkSymbol; emoji?: string }) => {
    const s = next?.symbol ?? symbol;
    const e = (next?.emoji ?? emoji).trim();
    if (kind === "symbol") onChange({ kind, name: s });
    else if (kind === "emoji") onChange(isEmoji(e) ? { kind, value: e } : null);
    else onChange({ kind });
  };
  const [kind, setKind] = useState<Kind>(value.kind);

  return (
    <fieldset className="grid gap-2.5">
      <legend className="mb-2 text-sm font-medium text-ink-200">Icon</legend>
      <Segmented
        label="Icon"
        value={kind}
        options={KINDS}
        onChange={(k) => {
          setKind(k);
          pick(k);
        }}
      />
      {kind === "auto" ? (
        <p className="flex items-center gap-2 text-sm text-ink-400">
          <span className="grid size-7 place-items-center rounded-lg bg-white/[0.06] text-ink-200">
            {platform.icon ? (
              <BrandIcon icon={platform.icon} className="size-4" />
            ) : (
              <Globe className="size-4" aria-hidden />
            )}
          </span>
          {platform.icon
            ? `The ${platform.name} logo. Nothing is loaded from the linked site.`
            : "Logos for known platforms; other sites get a globe in tile layouts only."}
        </p>
      ) : null}
      {kind === "symbol" ? (
        <div
          role="radiogroup"
          aria-label="Symbol"
          className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1"
        >
          {LINK_SYMBOLS.map((name) => {
            const label = SYMBOL_LABELS[name];
            const on = name === symbol;
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={label}
                title={label}
                onClick={() => {
                  setSymbol(name);
                  pick("symbol", { symbol: name });
                }}
                className={cn(
                  "grid h-10 place-items-center rounded-lg border border-transparent text-ink-300 transition-colors hover:bg-white/[0.06] hover:text-ink-100",
                  on && "border-(--accent)/50 bg-white/[0.08] text-(--accent)",
                )}
              >
                <LinkSymbolIcon name={name} className="size-[1.125rem]" />
              </button>
            );
          })}
        </div>
      ) : null}
      {kind === "emoji" ? (
        <div className="grid gap-1.5">
          <label htmlFor="link-icon-emoji" className="sr-only">
            Emoji
          </label>
          <Input
            id="link-icon-emoji"
            value={emoji}
            onChange={(e) => {
              setEmoji(e.target.value);
              pick("emoji", { emoji: e.target.value });
            }}
            placeholder="🎧"
            maxLength={16}
            aria-invalid={emoji !== "" && !emojiOk}
            aria-describedby="link-icon-emoji-hint"
            className="w-24 text-center text-lg"
          />
          <p
            id="link-icon-emoji-hint"
            className={cn("text-xs", error || (emoji && !emojiOk) ? "text-danger" : "text-ink-400")}
          >
            {error ??
              (emoji && !emojiOk ? "Use a single emoji." : "One emoji, from your keyboard.")}
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
