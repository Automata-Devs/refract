import { billing } from "@/config/billing";
import { can } from "@/config/plans";
import { isPlusMedia, PLUS_MEDIA_KINDS } from "@/lib/plus";
import { bannedNow } from "@/server/bans";
import { planOf } from "@/server/billing";
import { NextResponse } from "next/server";
import { imageInfo, stripJpegMetadata } from "@/lib/image";
import { gifSize, MEDIA_KINDS, type MediaKind, pngSize, sniff, stripId3 } from "@/lib/media";
import { audit, recentActions } from "@/server/audit";
import { newMediaKey, putMedia } from "@/server/media";
import { screenImage } from "@/server/automod";
import { getSession } from "@/server/session";

const UPLOADS_PER_DAY = 25;
const KINDS = ["bg", "bn", "au", "cu", "im"] as const satisfies readonly MediaKind[];

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Uploads a background, banner, music track, cursor or image. A route handler rather than a server
 * action because server action bodies are capped at 1 MB. Returns the new key; the caller then
 * saves it into the theme or a block, which checks the key belongs to the same user.
 */
export async function POST(req: Request) {
  // Cookies are SameSite=Lax, but also refuse requests that another site starts.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return fail("Forbidden", 403);
  const session = await getSession();
  if (!session) return fail("Sign in first", 401);
  if (bannedNow(session.user)) return fail("Forbidden", 403);
  const userId = session.user.id;

  const form = await req.formData().catch(() => null);
  const kind = form?.get("kind");
  const file = form?.get("file");
  if (!KINDS.includes(kind as (typeof KINDS)[number])) return fail("Unknown upload type");
  const plus = can(planOf(session.user), "plusLook");
  if (!plus && (PLUS_MEDIA_KINDS as readonly string[]).includes(kind as string)) {
    return fail(`Your own cursor is part of ${billing.name}.`, 403);
  }
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file");
  const spec = MEDIA_KINDS[kind as (typeof KINDS)[number]];
  if (file.size > spec.maxBytes) {
    return fail(`That file is too large. The limit is ${Math.round(spec.maxBytes / 2 ** 20)} MB.`);
  }
  if ((await recentActions(userId, "media.upload", 86_400_000)) >= UPLOADS_PER_DAY) {
    return fail("You've uploaded a lot today. Try again tomorrow.", 429);
  }

  let bytes = new Uint8Array(await file.arrayBuffer());
  const found = sniff(bytes);
  // Many phones and apps save M4A audio under MP4's general name.
  const format = kind === "au" && found === "mp4" ? "m4a" : found;
  if (!format || !(spec.formats as readonly string[]).includes(format)) {
    return fail(
      kind === "au"
        ? "That file can't be used as music. Try an MP3, OGG or M4A."
        : `That file type isn't supported for a ${spec.label}.`,
    );
  }
  if (!plus && isPlusMedia(`${kind}-.${format}`)) {
    return fail(`GIF and video backgrounds are part of ${billing.name}. Pictures are free.`, 403);
  }
  if (format === "png" || kind === "cu") {
    const size = format === "png" ? pngSize(bytes) : imageInfo(bytes);
    // Browsers ignore cursors larger than this.
    if (!size?.width || !size.height || size.width > 128 || size.height > 128) {
      return fail("A cursor can be up to 128 pixels on each side.");
    }
  } else if (format === "jpg" || format === "webp") {
    const info = imageInfo(bytes);
    if (!info || info.width > 4096 || info.height > 4096) {
      return fail("That image couldn't be processed. Try a JPG or PNG under 4096 pixels.");
    }
    bytes = new Uint8Array(stripJpegMetadata(bytes));
  }
  if (format === "gif") {
    const { width, height } = gifSize(bytes);
    if (!width || !height || width > 2048 || height > 2048) {
      return fail("GIFs can be up to 2048 pixels on each side.");
    }
  }
  if (format === "mp3") bytes = new Uint8Array(stripId3(bytes));

  const key = newMediaKey(kind as MediaKind, format);
  // Images are checked by AI before they're stored. Video and audio aren't checked automatically;
  // people can still report them.
  if (format === "jpg" || format === "webp" || format === "png" || format === "gif") {
    const mime = format === "jpg" ? "image/jpeg" : `image/${format}`;
    const refused = await screenImage(session.user, bytes, mime, { mediaKey: key });
    if (refused) return fail(refused, 422);
  }
  await putMedia(key, bytes);
  await audit(userId, "media.upload", { type: "media", id: key }, { bytes: bytes.length });
  return NextResponse.json({ key });
}
