/**
 * What the bot's AI check looks at besides message text: pictures in messages (uploads, link
 * previews, GIFs, stickers and a still from each video) and a member's profile (names, avatars
 * and banners). Pure functions, so they're tested without Discord.
 *
 * Discord never gives bots a member's bio ("About me") or pronouns, so those can't be checked.
 */

export type MediaAttachment = {
  id?: string;
  url: string;
  proxy_url?: string;
  filename: string;
  content_type?: string;
  size?: number;
  width?: number | null;
  height?: number | null;
};

export type MediaEmbed = {
  type?: string;
  url?: string;
  image?: { url?: string; proxy_url?: string; width?: number; height?: number };
  thumbnail?: { url?: string; proxy_url?: string; width?: number; height?: number };
  video?: { url?: string; proxy_url?: string; width?: number; height?: number };
};

export type MediaSticker = { id: string; name?: string; format_type: number };

/** One picture to check, as a URL that serves a still image. */
export type Picture = { url: string; what: string };

/** The most pictures checked per message, so a 10-image post can't drain the AI allowance. */
export const MAX_PICTURES = 4;
/** Size the stills are scaled to: plenty for the model, and small to send. */
const MAX_SIDE = 768;

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i;

function fit(width?: number | null, height?: number | null) {
  if (!width || !height) return null;
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/**
 * A still of an image or video through Discord's media proxy: it converts GIFs and videos to one
 * frame and scales them. Signed query parameters (ex, is, hm) are kept.
 */
export function stillUrl(
  proxy: string,
  size?: { width?: number | null; height?: number | null },
  format: "jpeg" | "webp" = "jpeg",
): string | null {
  let u: URL;
  try {
    u = new URL(proxy);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  u.searchParams.set("format", format);
  const s = fit(size?.width, size?.height);
  if (s) {
    u.searchParams.set("width", String(s.width));
    u.searchParams.set("height", String(s.height));
  }
  return u.toString();
}

const isVideo = (a: MediaAttachment) =>
  a.content_type?.startsWith("video/") || VIDEO_EXT.test(a.filename);
const isImage = (a: MediaAttachment) =>
  a.content_type?.startsWith("image/") || IMAGE_EXT.test(a.filename);

/** Every picture in a message worth checking, up to MAX_PICTURES, without repeats. */
export function picturesIn(m: {
  attachments?: MediaAttachment[];
  embeds?: MediaEmbed[];
  sticker_items?: MediaSticker[];
}): Picture[] {
  const out: Picture[] = [];
  const add = (url: string | null, what: string) => {
    if (url && !out.some((p) => p.url === url)) out.push({ url, what });
  };
  for (const a of m.attachments ?? []) {
    const base = a.proxy_url ?? a.url;
    if (isVideo(a)) add(stillUrl(base, a), `video ${a.filename}`);
    else if (isImage(a)) add(stillUrl(base, a), `image ${a.filename}`);
  }
  for (const e of m.embeds ?? []) {
    // Link previews, GIFs from Tenor or Giphy, and video thumbnails.
    const pic = e.image ?? e.thumbnail;
    const src = pic?.proxy_url ?? pic?.url;
    if (src) add(stillUrl(src, pic), e.type === "gifv" ? "GIF" : "link preview");
  }
  for (const s of m.sticker_items ?? []) {
    // 3 is Lottie (vector animation): no picture to check.
    if (s.format_type === 3) continue;
    add(`https://media.discordapp.net/stickers/${s.id}.png?size=320`, `sticker ${s.name ?? s.id}`);
  }
  return out.slice(0, MAX_PICTURES);
}

export type ProfileUser = {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
  banner?: string | null;
  bot?: boolean;
};
export type ProfileMember = {
  nick?: string | null;
  avatar?: string | null;
  banner?: string | null;
};

/** A profile part the AI check reads. `key` changes whenever the member changes that part. */
export type ProfilePart =
  | { kind: "name"; field: "username" | "display name" | "nickname"; text: string; key: string }
  | {
      kind: "image";
      field: "avatar" | "banner" | "server avatar" | "server banner";
      url: string;
      key: string;
    };

const CDN = "https://cdn.discordapp.com";

/** The names and pictures on a member's profile. Animated pictures are checked as a still. */
export function profileParts(guildId: string, u: ProfileUser, m?: ProfileMember | null) {
  const parts: ProfilePart[] = [];
  const name = (field: "username" | "display name" | "nickname", text?: string | null) => {
    if (text?.trim())
      parts.push({ kind: "name", field, text: text.trim(), key: `${field}:${text}` });
  };
  name("username", u.username);
  name("display name", u.global_name);
  name("nickname", m?.nick);
  const img = (
    field: "avatar" | "banner" | "server avatar" | "server banner",
    path: string,
    hash?: string | null,
  ) => {
    if (hash)
      parts.push({
        kind: "image",
        field,
        url: `${CDN}/${path}/${hash}.png?size=512`,
        key: `${field}:${hash}`,
      });
  };
  img("avatar", `avatars/${u.id}`, u.avatar);
  img("banner", `banners/${u.id}`, u.banner);
  img("server avatar", `guilds/${guildId}/users/${u.id}/avatars`, m?.avatar);
  img("server banner", `guilds/${guildId}/users/${u.id}/banners`, m?.banner);
  return parts;
}

/** The names as one line for the text model, e.g. `username: x | nickname: y`. */
export const namesText = (parts: ProfilePart[]) =>
  parts
    .filter((p): p is Extract<ProfilePart, { kind: "name" }> => p.kind === "name")
    .map((p) => `${p.field}: ${p.text}`)
    .join("\n");

/** What the bot does about a profile the AI flags. */
export const PROFILE_ACTIONS = ["alert", "timeout", "kick"] as const;
export type ProfileAction = (typeof PROFILE_ACTIONS)[number];
