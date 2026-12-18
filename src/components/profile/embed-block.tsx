"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { useConsent } from "@/components/cookie-consent";
import { BrandIcon } from "@/components/ui/brand-icon";
import { EMBED_LABEL, embedSize, embedSrc, parseEmbed, platformOf } from "@/lib/platforms";

/**
 * Click-to-load embed. Nothing is requested from the provider (no third-party cookies, no IP
 * shared) until the visitor presses play, or has allowed embedded players in the cookie
 * settings. The iframe URL is rebuilt from the parsed id.
 */
export function EmbedBlock({
  url,
  title,
  preview,
}: {
  url: string;
  title: string;
  preview?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const allowed = useConsent()?.embeds === true;
  const loaded = pressed || (allowed && !preview);
  const embed = parseEmbed(url);
  if (!embed) return null;
  const provider = EMBED_LABEL[embed.provider];
  const label = title || `Play on ${provider}`;
  const size = embedSize(embed);
  // Tall players start as a compact placeholder and grow when the visitor presses play.
  const placeholder = size === "aspect-video" ? size : "h-[160px]";

  if (loaded) {
    return (
      <iframe
        src={embedSrc(embed, location.hostname)}
        title={label}
        className={`w-full rounded-(--p-radius) border-0 ${size}`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
      />
    );
  }
  const icon = platformOf(url).icon;
  return (
    <button
      type="button"
      onClick={() => setPressed(true)}
      disabled={preview}
      className={`group relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-(--p-radius) border border-(--p-border) bg-(--p-item) p-4 text-center transition-colors enabled:hover:bg-(--p-item-hover) ${placeholder}`}
    >
      <span className="grid size-12 place-items-center rounded-full bg-(--accent) text-(--on-accent) shadow-[0_8px_24px_-8px_var(--accent)] transition-transform group-enabled:group-hover:scale-105">
        <Play className="size-5 translate-x-px fill-current" aria-hidden />
      </span>
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-1.5 text-xs text-(--p-faint)">
        {icon ? <BrandIcon icon={icon} className="size-3" /> : null}
        Loads {provider}, which may set cookies
      </span>
    </button>
  );
}
