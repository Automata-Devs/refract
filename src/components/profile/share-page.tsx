"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

/** A small floating button: the system share sheet where there is one, copy the link elsewhere. */
export function SharePage({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url = location.origin + location.pathname;
        if (navigator.share && matchMedia("(pointer: coarse)").matches) {
          await navigator.share({ title, url }).catch(() => undefined);
          return;
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="z-30 inline-flex h-9 items-center gap-2 rounded-full border border-(--p-border) bg-(--p-surface) px-3.5 text-sm text-(--p-muted) shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] backdrop-blur-xl transition-colors hover:text-(--p-text) sm:fixed sm:bottom-4 sm:left-4 sm:h-10"
    >
      {copied ? (
        <Check className="size-4" aria-hidden />
      ) : (
        <Share2 className="size-4" aria-hidden />
      )}
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
