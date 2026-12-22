import { z } from "zod";
import { parseEmbed } from "@/lib/platforms";
import { linkIconSchema } from "@/lib/link-icons";
import { linkLookSchema } from "@/lib/link-look";
import { linkUrlSchema } from "./url";

// Strip control characters that could break layouts or hide text; keep newlines in bios.
const clean = (s: string) =>
  s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");

export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 300;
export const LINK_TITLE_MAX = 80;

export const profileDetailsSchema = z.object({
  displayName: z
    .string()
    .transform(clean)
    .pipe(z.string().trim().min(1, "Add a display name").max(DISPLAY_NAME_MAX)),
  bio: z
    .string()
    .transform(clean)
    .pipe(z.string().trim().max(BIO_MAX, `Keep your bio under ${BIO_MAX} characters`))
    .transform((s) => s.replace(/\n{3,}/g, "\n\n")),
});

export const linkInputSchema = z.object({
  title: z
    .string()
    .transform(clean)
    .pipe(z.string().trim().min(1, "Add a title").max(LINK_TITLE_MAX)),
  url: linkUrlSchema,
});

export const idSchema = z.uuid();

export const headerInputSchema = z.object({
  title: z
    .string()
    .transform(clean)
    .pipe(z.string().trim().min(1, "Add a title").max(LINK_TITLE_MAX)),
});

const when = z.iso.datetime({ offset: true }).nullable();

export const linkSettingsSchema = z
  .object({
    featured: z.boolean(),
    startsAt: when,
    endsAt: when,
    icon: linkIconSchema.optional(),
    look: linkLookSchema
      .extend({
        note: z
          .string()
          .transform((s) => clean(s).replace(/\s+/g, " ").trim())
          .pipe(linkLookSchema.shape.note),
      })
      .optional(),
  })
  .refine((s) => !s.startsAt || !s.endsAt || new Date(s.endsAt) > new Date(s.startsAt), {
    message: "The end must be after the start",
    path: ["endsAt"],
  });

export const socialInputSchema = z.object({ url: linkUrlSchema });

export const embedInputSchema = z
  .object({
    url: linkUrlSchema,
    title: z
      .string()
      .optional()
      .default("")
      .transform(clean)
      .pipe(z.string().trim().max(LINK_TITLE_MAX)),
  })
  .transform((v, ctx) => {
    const embed = parseEmbed(v.url);
    if (!embed) {
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message:
          "Paste a link to a YouTube, Spotify, SoundCloud, Twitch, TikTok or Apple Music page",
      });
      return z.NEVER;
    }
    return { ...v, embed };
  });
