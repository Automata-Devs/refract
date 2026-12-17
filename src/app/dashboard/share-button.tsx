"use client";

import { Check, Copy, Download, QrCode, X } from "lucide-react";
import QRCode from "qrcode";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Codes = { pageUrl: string; svg: string; png: string };

/** Share dialog: copy the link or download a QR code. QR scans are tagged so analytics can count them. */
export function ShareButton({ slug }: { slug: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [codes, setCodes] = useState<Codes | null>(null);
  const [copied, setCopied] = useState(false);

  async function open() {
    dialog.current?.showModal();
    const pageUrl = `${location.origin}/${slug}`;
    const target = `${pageUrl}?s=qr`;
    const options = {
      errorCorrectionLevel: "M",
      margin: 2,
      color: { dark: "#07080a", light: "#ffffff" },
    } as const;
    const [svg, png] = await Promise.all([
      QRCode.toString(target, { ...options, type: "svg" }),
      QRCode.toDataURL(target, { ...options, width: 1024 }),
    ]);
    setCodes({ pageUrl, svg: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, png });
  }

  return (
    <>
      <Button variant="glass" size="sm" onClick={open}>
        <QrCode className="size-4" aria-hidden />
        Share
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="share-title"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-(--radius-pane) border border-white/10 bg-ink-900 p-6 text-ink-100 backdrop:bg-black/60 backdrop:backdrop-blur-sm"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="share-title" className="font-display text-2xl tracking-tight">
            Share your page
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="grid size-8 place-items-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-(--radius-control) border border-white/10 bg-ink-950/60 p-1.5 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm text-ink-300">
            {codes?.pageUrl.replace(/^https?:\/\//, "") ?? `…/${slug}`}
          </span>
          <Button
            size="sm"
            variant="glass"
            disabled={!codes}
            onClick={async () => {
              await navigator.clipboard.writeText(codes!.pageUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>

        <div className="mx-auto mt-5 aspect-square w-56 overflow-hidden rounded-2xl bg-white p-2">
          {codes ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={codes.svg}
              alt={`QR code linking to ${codes.pageUrl}`}
              className="size-full"
            />
          ) : null}
        </div>
        <p className="mt-3 text-center text-sm text-ink-400">
          Scans show up as &ldquo;QR code&rdquo; in your analytics.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <a
            href={codes?.svg}
            download={`${slug}-qr.svg`}
            aria-disabled={!codes}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-(--radius-control) border border-white/10 text-sm hover:bg-white/[0.06]"
          >
            <Download className="size-4" aria-hidden />
            SVG
          </a>
          <a
            href={codes?.png}
            download={`${slug}-qr.png`}
            aria-disabled={!codes}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-(--radius-control) border border-white/10 text-sm hover:bg-white/[0.06]"
          >
            <Download className="size-4" aria-hidden />
            PNG
          </a>
        </div>
      </dialog>
    </>
  );
}
