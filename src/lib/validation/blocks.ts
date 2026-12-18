import { z } from "zod";
import { parseCardUrl } from "@/lib/cards";
import { MEDIA_KEY } from "@/lib/media";
import { linkUrlSchema } from "./url";

const clean = (s: string) =>
  s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");

const text = (max: number, required?: string) =>
  z
    .string()
    .optional()
    .default("")
    .transform(clean)
    .pipe(required ? z.string().trim().min(1, required).max(max) : z.string().trim().max(max));

const imageKey = z
  .string()
  .regex(MEDIA_KEY)
  .refine((k) => k.startsWith("im-"), "Upload an image");

const optionalUrl = z
  .string()
  .optional()
  .default("")
  .transform((s) => s.trim())
  .pipe(z.union([z.literal(""), linkUrlSchema]));

export const TEXT_BODY_MAX = 2000;
export const GALLERY_MAX = 12;
export const FAQ_MAX = 12;
export const DIVIDERS = ["line", "dots", "space"] as const;
export const GALLERY_LAYOUTS = ["grid", "carousel"] as const;

/** Content blocks: everything on a page that isn't a link, header, social icon or embed. */
export const contentBlockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    title: text(80),
    body: text(TEXT_BODY_MAX, "Write something"),
  }),
  z.object({
    type: z.literal("image"),
    title: text(120),
    key: imageKey,
    alt: text(200),
    href: optionalUrl,
  }),
  z.object({
    type: z.literal("gallery"),
    title: text(80),
    layout: z.enum(GALLERY_LAYOUTS).default("grid"),
    images: z
      .array(z.object({ key: imageKey, alt: text(200) }))
      .min(1, "Add at least one image")
      .max(GALLERY_MAX, `Up to ${GALLERY_MAX} images`),
  }),
  z.object({
    type: z.literal("countdown"),
    title: text(80, "Name the moment you're counting down to"),
    at: z.iso.datetime({ offset: true, error: "Pick a date and time" }),
    doneText: text(80),
  }),
  z.object({
    type: z.literal("divider"),
    style: z.enum(DIVIDERS).default("line"),
  }),
  z.object({
    type: z.literal("faq"),
    title: text(80),
    items: z
      .array(z.object({ q: text(150, "Add a question"), a: text(800, "Add an answer") }))
      .min(1, "Add at least one question")
      .max(FAQ_MAX, `Up to ${FAQ_MAX} questions`),
  }),
  z.object({
    type: z.literal("card"),
    url: linkUrlSchema.refine((u) => parseCardUrl(u) !== null, {
      message: "Paste a GitHub repository or a Discord invite link",
    }),
  }),
]);

export type ContentBlock = z.infer<typeof contentBlockSchema>;
export type ContentType = ContentBlock["type"];
export const CONTENT_TYPES = [
  "text",
  "image",
  "gallery",
  "countdown",
  "divider",
  "faq",
  "card",
] as const satisfies readonly ContentType[];

/** Splits validated input into the block's columns. */
export function toBlockRow(b: ContentBlock) {
  const { type, ...rest } = b;
  const title = "title" in rest ? rest.title : "";
  const url = b.type === "image" && b.href ? b.href : b.type === "card" ? b.url : null;
  const data: Record<string, unknown> = { ...rest };
  delete data.title;
  delete data.href;
  delete data.url;
  return { type, title, url, data };
}

/** Reads stored block columns back as a content block, or null if they no longer validate. */
export function fromBlockRow(row: {
  type: string;
  title: string;
  url: string | null;
  data: unknown;
}): ContentBlock | null {
  const parsed = contentBlockSchema.safeParse({
    ...(row.data as object),
    type: row.type,
    title: row.title,
    href: row.url ?? "",
    url: row.url ?? "",
  });
  return parsed.success ? parsed.data : null;
}
