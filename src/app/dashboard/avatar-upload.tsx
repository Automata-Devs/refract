"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { removeAvatar, uploadAvatar } from "./actions";
import { usePageId } from "./page-context";

const SIZE = 640;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/**
 * Crops to a centred square and re-encodes at 640×640. Re-encoding through a canvas also drops
 * EXIF data such as GPS location. Safari can't encode WebP, so it falls back to JPEG.
 */
async function toAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    SIZE,
    SIZE,
  );
  bitmap.close();
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("encode failed");
  return jpeg;
}

export function AvatarUpload({
  avatarKey,
  initial,
}: {
  avatarKey: string | null;
  initial: string;
}) {
  const pageId = usePageId();
  const input = useRef<HTMLInputElement>(null);
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="size-16 shrink-0 overflow-hidden rounded-full border border-white/10 bg-ink-900">
        {avatarKey ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/media/${avatarKey}`} alt="Your avatar" className="size-full object-cover" />
        ) : (
          <span
            className="grid size-full place-items-center font-display text-2xl text-ink-300"
            aria-hidden
          >
            {initial}
          </span>
        )}
      </div>
      <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
        <div className="flex flex-wrap gap-2">
          <Button
            id="edit-avatar"
            variant="glass"
            size="sm"
            disabled={pending}
            onClick={() => input.current?.click()}
          >
            <ImageUp className="size-4" aria-hidden />
            {pending ? "Uploading…" : avatarKey ? "Change avatar" : "Upload avatar"}
          </Button>
          {avatarKey ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await removeAvatar(pageId);
                  setError(res.ok ? null : res.error);
                  if (res.ok) toast.success("Avatar removed.");
                })
              }
            >
              <Trash2 className="size-4" aria-hidden />
              Remove
            </Button>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          className="sr-only"
          aria-label="Avatar image"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > MAX_INPUT_BYTES) return setError("That file is over 15 MB.");
            start(async () => {
              let image: Blob;
              try {
                image = await toAvatar(file);
              } catch {
                return setError("That image couldn't be read. Try a JPG or PNG.");
              }
              const form = new FormData();
              form.set("avatar", image);
              form.set("page", pageId);
              const res = await uploadAvatar(form).catch(() => null);
              setError(res?.ok ? null : (res?.error ?? "Upload failed. Try again."));
              if (res?.ok) toast.success("Avatar updated.");
            });
          }}
        />
        <p className="text-sm text-ink-400">Square images work best. We strip location data.</p>
      </div>
    </div>
  );
}
