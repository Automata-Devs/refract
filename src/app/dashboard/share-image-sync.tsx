"use client";

import { useEffect, useState } from "react";
import { type ShareCardInput } from "@/lib/share-image";
import { uploadShareImage } from "./actions";
import { usePageId } from "./page-context";
import { drawShareCard } from "./share-card";

/**
 * Keeps the page's share card in step with the saved profile: when what's saved differs from
 * what the stored card shows, it redraws the card here and uploads it. Also shows the card.
 */
export function ShareImageSync({
  input,
  hash,
  storedHash,
}: {
  input: ShareCardInput;
  hash: string;
  storedHash: string | null;
}) {
  const pageId = usePageId();
  const [url, setUrl] = useState<string | null>(null);
  const key = JSON.stringify(input);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    const timer = setTimeout(async () => {
      const blob = await drawShareCard(JSON.parse(key), location.host);
      if (!blob || cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      if (storedHash !== hash) {
        const form = new FormData();
        form.set("image", blob, "share.jpg");
        form.set("hash", hash);
        form.set("page", pageId);
        await uploadShareImage(form).catch(() => undefined);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key, hash, storedHash, pageId]);

  return (
    <figure className="grid gap-2">
      <div className="aspect-[1200/630] overflow-hidden rounded-(--radius-control) border border-white/10 bg-ink-900">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
          <img src={url} alt="Preview of your share card" className="size-full object-cover" />
        ) : null}
      </div>
      <figcaption className="text-sm text-ink-400">
        Shown when someone shares your page in a chat or on social media. It updates by itself when
        you save changes.
      </figcaption>
    </figure>
  );
}
