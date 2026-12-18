import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { fromBlockRow } from "@/lib/validation/blocks";
import { Countdown } from "./countdown";
import { InfoCard } from "./info-card";
import { RichText } from "./rich-text";

const media = (key: string) => `/media/${key}`;

function Caption({ text, align }: { text: string; align: "center" | "left" }) {
  if (!text) return null;
  return (
    <p
      className={cn(
        "mt-2 text-sm text-(--p-muted)",
        align === "left" ? "text-left" : "text-center",
      )}
    >
      {text}
    </p>
  );
}

/** Text, image, gallery, countdown, divider and FAQ blocks. Returns null for stored data that no longer validates. */
export function ContentBlock({
  block,
  align,
  preview,
}: {
  block: { id: string; type: string; title: string; url: string | null; data?: unknown };
  align: "center" | "left";
  preview: boolean;
}) {
  const b = fromBlockRow({ ...block, data: block.data ?? {} });
  if (!b) return null;
  const left = align === "left";

  switch (b.type) {
    case "text":
      return (
        <div className={cn("px-1 py-1", left ? "text-left" : "text-center")}>
          {b.title ? <p className="mb-1.5 font-semibold">{b.title}</p> : null}
          <RichText
            text={b.body}
            className="text-[0.9375em] leading-relaxed break-words text-(--p-muted)"
          />
        </div>
      );
    case "image": {
      const img = (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={media(b.key)}
          alt={b.alt}
          loading="lazy"
          decoding="async"
          className="w-full rounded-(--p-radius) border border-(--p-border) object-cover"
        />
      );
      return (
        <figure>
          {b.href && !preview ? (
            <a
              href={`/go/${block.id}`}
              rel="nofollow ugc"
              className="block transition-transform duration-200 hover:-translate-y-0.5"
            >
              {img}
            </a>
          ) : (
            img
          )}
          {b.title ? (
            <figcaption>
              <Caption text={b.title} align={align} />
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case "gallery":
      return (
        <figure>
          {b.title ? (
            <figcaption
              className={cn("mb-2 text-sm font-medium", left ? "text-left" : "text-center")}
            >
              {b.title}
            </figcaption>
          ) : null}
          <ul
            className={cn(
              b.layout === "carousel"
                ? "flex snap-x snap-mandatory [scrollbar-width:thin] gap-2 overflow-x-auto pb-2"
                : cn(
                    "grid gap-2",
                    b.images.length === 1 ? "grid-cols-1" : "grid-cols-2",
                    b.images.length >= 5 && "sm:grid-cols-3",
                  ),
            )}
          >
            {b.images.map((im) => (
              <li
                key={im.key}
                className={cn(b.layout === "carousel" && "w-[78%] shrink-0 snap-center")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={media(im.key)}
                  alt={im.alt}
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full rounded-(--p-radius) border border-(--p-border) object-cover"
                />
              </li>
            ))}
          </ul>
        </figure>
      );
    case "countdown":
      return <Countdown title={b.title} at={b.at} doneText={b.doneText} />;
    case "divider":
      return b.style === "space" ? (
        <div className="h-6" aria-hidden />
      ) : b.style === "dots" ? (
        <div className="py-2 text-center tracking-[0.6em] text-(--p-faint)" aria-hidden>
          •••
        </div>
      ) : (
        <hr className="my-2 border-0 border-t border-(--p-border)" />
      );
    case "card":
      return <InfoCard id={block.id} data={block.data} preview={preview} />;
    case "faq":
      return (
        <div>
          {b.title ? (
            <p className={cn("mb-2 font-semibold", left ? "text-left" : "text-center")}>
              {b.title}
            </p>
          ) : null}
          <div className="grid gap-2">
            {b.items.map((item, i) => (
              <details
                key={i}
                className="group rounded-(--p-radius) border border-(--p-border) bg-(--p-item) text-left"
              >
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{item.q}</span>
                  <ChevronDown
                    className="size-4 shrink-0 opacity-60 transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <RichText
                  text={item.a}
                  className="px-4 pb-4 text-[0.9375em] leading-relaxed break-words text-(--p-muted)"
                />
              </details>
            ))}
          </div>
        </div>
      );
  }
}
