"use client";

import { Download } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Segmented } from "../controls";

type Codes = { pageUrl: string; svg: string; png: string };
type Style = "classic" | "paper" | "lumen";

// Always dark modules on a light ground: inverted codes don't scan on every phone.
const STYLES: Record<Style, { dark: string; light: string }> = {
  classic: { dark: "#07080a", light: "#ffffff" },
  paper: { dark: "#21262d", light: "#f5f4f0" },
  lumen: { dark: "#07080a", light: "#d4ff4f" },
};

/** A QR code for the page, in a few colourways. Scans are tagged so analytics can count them. */
export function QrPanel({ slug }: { slug: string }) {
  const [style, setStyle] = useState<Style>("classic");
  const [codes, setCodes] = useState<Codes | null>(null);

  useEffect(() => {
    let cancelled = false;
    const pageUrl = `${location.origin}/${slug}`;
    const target = `${pageUrl}?s=qr`;
    const options = { errorCorrectionLevel: "M", margin: 2, color: STYLES[style] } as const;
    Promise.all([
      QRCode.toString(target, { ...options, type: "svg" }),
      QRCode.toDataURL(target, { ...options, width: 1024 }),
    ]).then(([svg, png]) => {
      if (cancelled) return;
      setCodes({
        pageUrl,
        svg: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        png,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [slug, style]);

  return (
    <div className="grid gap-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
      <div
        className={cn(
          "mx-auto aspect-square w-52 overflow-hidden rounded-2xl p-2 ring-1 ring-white/10",
          style === "paper" ? "bg-paper" : style === "lumen" ? "bg-lumen" : "bg-white",
        )}
      >
        {codes ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={codes.svg} alt={`QR code linking to ${codes.pageUrl}`} className="size-full" />
        ) : null}
      </div>
      <div className="grid gap-4">
        <Segmented
          label="Colours"
          value={style}
          onChange={setStyle}
          options={[
            { value: "classic", label: "Classic" },
            { value: "paper", label: "Paper" },
            { value: "lumen", label: "Lumen" },
          ]}
        />
        <p className="text-sm text-ink-400">
          Print it on a poster, a sticker or a stream overlay. Scans show up as &ldquo;QR
          code&rdquo; in your analytics.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(["svg", "png"] as const).map((type) => (
            <a
              key={type}
              href={codes?.[type]}
              download={`${slug}-qr.${type}`}
              aria-disabled={!codes}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-(--radius-control) border border-white/10 text-sm hover:bg-white/[0.06]"
            >
              <Download className="size-4" aria-hidden />
              {type.toUpperCase()}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
