"use client";

import { toast } from "@/components/ui/toast";
import { Loader2, Upload, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { acceptFor, isVideo, MEDIA_KINDS, type MediaKind } from "@/lib/media";

/** Longest side, in pixels, that still images are scaled down to before upload. */
const MAX_SIDE: Record<MediaKind, number> = {
  av: 640,
  bg: 2400,
  bn: 1800,
  au: 0,
  cu: 48,
  im: 1600,
};

/**
 * Re-encodes still images in the browser: smaller files, and the canvas drops EXIF data such as
 * GPS location. GIFs (to keep the animation), video and audio are sent as they are.
 */
async function prepare(file: File, kind: MediaKind): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE[kind] / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  if (kind === "cu") {
    // JPEG would fill the see-through parts in.
    const png = await encode("image/png");
    if (png) return png;
  }
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("encode failed");
  return jpeg;
}

export async function uploadMedia(file: File, kind: MediaKind): Promise<string> {
  const body = new FormData();
  body.set("kind", kind);
  body.set("file", await prepare(file, kind));
  const res = await fetch("/api/media", { method: "POST", body });
  const json = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
  if (!res.ok || !json.key) throw new Error(json.error ?? "Upload failed. Try again.");
  return json.key;
}

/** Pick-and-upload control with a small preview of the current file. */
export function MediaUpload({
  kind,
  label,
  value,
  onChange,
  hint,
  locked,
  stills,
}: {
  kind: MediaKind;
  label: string;
  value: string | null;
  onChange: (key: string | null) => void;
  hint?: string;
  /** Uploading is off (a Refract Prism upload on the free plan); removing still works. */
  locked?: boolean;
  /** Pictures only: GIFs and videos need Refract Prism here. */
  stills?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };
  const limit = Math.round(MEDIA_KINDS[kind].maxBytes / 2 ** 20);

  return (
    <div className="grid gap-2">
      <span id={id} className="text-sm font-medium text-ink-200">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <span className="relative grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-ink-900 text-xs text-ink-300">
            {kind === "au" ? (
              "♪ Track"
            ) : isVideo(value) ? (
              <video src={`/media/${value}`} muted className="size-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/${value}`}
                alt=""
                className={kind === "cu" ? "max-h-12" : "size-full object-cover"}
              />
            )}
          </span>
        ) : null}
        <button
          type="button"
          aria-describedby={id}
          disabled={busy || locked}
          onClick={() => input.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-(--radius-control) border border-white/10 px-3.5 text-sm text-ink-200 transition-colors hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="size-4" aria-hidden />
          )}
          {busy ? "Uploading…" : value ? "Replace" : "Upload"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex h-9 items-center gap-1.5 rounded-(--radius-control) px-3 text-sm text-ink-300 hover:text-ink-100"
          >
            <X className="size-4" aria-hidden />
            Remove
          </button>
        ) : null}
        <input
          ref={input}
          type="file"
          hidden
          accept={acceptFor(kind, stills)}
          aria-label={`${label} file`}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setError(null);
            try {
              onChange(await uploadMedia(file, kind));
            } catch (err) {
              setError(err instanceof Error ? err.message : "Upload failed");
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      <p className="text-xs text-ink-400">
        {hint ? `${hint} ` : ""}Up to {limit} MB.
      </p>
    </div>
  );
}
