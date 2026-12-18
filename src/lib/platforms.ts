import {
  siApplemusic,
  siArtstation,
  siBandcamp,
  siBehance,
  siBluesky,
  siBuymeacoffee,
  siDeviantart,
  siDevdotto,
  siDiscord,
  siDribbble,
  siEpicgames,
  siEtsy,
  siFacebook,
  siGithub,
  siGitlab,
  siGumroad,
  siHuggingface,
  siInstagram,
  siItchdotio,
  siKick,
  siKofi,
  siLetterboxd,
  siMedium,
  siNpm,
  siPatreon,
  siPinterest,
  siPixiv,
  siPlaystation,
  siReddit,
  siRoblox,
  siSnapchat,
  siSoundcloud,
  siSpotify,
  siStackoverflow,
  siSteam,
  siSubstack,
  siTelegram,
  siThreads,
  siTiktok,
  siTumblr,
  siTwitch,
  siVimeo,
  siVrchat,
  siWhatsapp,
  siX,
  siYoutube,
  type SimpleIcon,
} from "simple-icons";

export type Platform = { name: string; icon: SimpleIcon | null };

/** Hostname → platform. Subdomains match too (e.g. `name.itch.io`). */
const PLATFORMS: [string[], string, SimpleIcon][] = [
  [["github.com"], "GitHub", siGithub],
  [["gitlab.com"], "GitLab", siGitlab],
  [["x.com", "twitter.com"], "X", siX],
  [["instagram.com"], "Instagram", siInstagram],
  [["tiktok.com"], "TikTok", siTiktok],
  [["youtube.com", "youtu.be"], "YouTube", siYoutube],
  [["twitch.tv"], "Twitch", siTwitch],
  [["kick.com"], "Kick", siKick],
  [["discord.gg", "discord.com"], "Discord", siDiscord],
  [["bsky.app"], "Bluesky", siBluesky],
  [["threads.net", "threads.com"], "Threads", siThreads],
  [["open.spotify.com", "spotify.com"], "Spotify", siSpotify],
  [["music.apple.com"], "Apple Music", siApplemusic],
  [["soundcloud.com"], "SoundCloud", siSoundcloud],
  [["bandcamp.com"], "Bandcamp", siBandcamp],
  [["steamcommunity.com", "store.steampowered.com"], "Steam", siSteam],
  [["itch.io"], "itch.io", siItchdotio],
  [["epicgames.com"], "Epic Games", siEpicgames],
  [["playstation.com"], "PlayStation", siPlaystation],
  [["roblox.com"], "Roblox", siRoblox],
  [["vrchat.com"], "VRChat", siVrchat],
  [["ko-fi.com"], "Ko-fi", siKofi],
  [["patreon.com"], "Patreon", siPatreon],
  [["buymeacoffee.com"], "Buy Me a Coffee", siBuymeacoffee],
  [["gumroad.com"], "Gumroad", siGumroad],
  [["etsy.com"], "Etsy", siEtsy],
  [["artstation.com"], "ArtStation", siArtstation],
  [["behance.net"], "Behance", siBehance],
  [["dribbble.com"], "Dribbble", siDribbble],
  [["deviantart.com"], "DeviantArt", siDeviantart],
  [["pixiv.net"], "pixiv", siPixiv],
  [["reddit.com"], "Reddit", siReddit],
  [["facebook.com"], "Facebook", siFacebook],
  [["snapchat.com"], "Snapchat", siSnapchat],
  [["pinterest.com"], "Pinterest", siPinterest],
  [["tumblr.com"], "Tumblr", siTumblr],
  [["vimeo.com"], "Vimeo", siVimeo],
  [["medium.com"], "Medium", siMedium],
  [["substack.com"], "Substack", siSubstack],
  [["dev.to"], "DEV", siDevdotto],
  [["stackoverflow.com"], "Stack Overflow", siStackoverflow],
  [["npmjs.com"], "npm", siNpm],
  [["huggingface.co"], "Hugging Face", siHuggingface],
  [["letterboxd.com"], "Letterboxd", siLetterboxd],
  [["t.me", "telegram.me"], "Telegram", siTelegram],
  [["wa.me", "whatsapp.com"], "WhatsApp", siWhatsapp],
];

/** How many platforms get their own icon. */
export const PLATFORM_COUNT = PLATFORMS.length;

export function platformOf(url: string | null): Platform {
  if (!url) return { name: "Link", icon: null };
  if (url.startsWith("mailto:")) return { name: "Email", icon: null };
  if (url.startsWith("tel:")) return { name: "Phone", icon: null };
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return { name: "Link", icon: null };
  }
  for (const [domains, name, icon] of PLATFORMS) {
    if (domains.some((d) => host === d || host.endsWith(`.${d}`))) return { name, icon };
  }
  return { name: host, icon: null };
}

export type Embed =
  | { provider: "youtube"; id: string }
  | {
      provider: "spotify";
      kind: "track" | "album" | "playlist" | "episode" | "show" | "artist";
      id: string;
    }
  | { provider: "soundcloud"; path: string }
  | { provider: "twitch"; kind: "channel" | "video" | "clip"; id: string }
  | { provider: "tiktok"; id: string }
  | {
      provider: "applemusic";
      country: string;
      kind: "album" | "playlist" | "song" | "station";
      slug: string;
      id: string;
      song?: string;
    };

const SC_NAME = /^[a-z0-9_-]{1,100}$/;

/** Recognises embeddable URLs. Only known providers and strictly shaped ids are accepted. */
export function parseEmbed(url: string): Embed | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const hostname = u.hostname.toLowerCase();
  const path = u.pathname.replace(/\/+$/, "");

  if (hostname === "music.apple.com" || hostname === "embed.music.apple.com") {
    const m = path.match(
      /^\/([a-z]{2})\/(album|playlist|song|station)\/([a-z0-9%-]{1,120})\/((?:pl|ra)\.[A-Za-z0-9-]{1,64}|\d{1,15})$/,
    );
    if (!m) return null;
    const song = u.searchParams.get("i");
    return {
      provider: "applemusic",
      country: m[1],
      kind: m[2] as "album",
      slug: m[3],
      id: m[4],
      ...(m[2] === "album" && song && /^\d{1,15}$/.test(song) ? { song } : {}),
    };
  }

  const host = hostname.replace(/^(www|m|music)\./, "");
  const yt = /^[\w-]{11}$/;
  if (host === "youtube.com") {
    const id =
      u.pathname === "/watch"
        ? u.searchParams.get("v")
        : u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1];
    return id && yt.test(id) ? { provider: "youtube", id } : null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1);
    return yt.test(id) ? { provider: "youtube", id } : null;
  }
  if (host === "open.spotify.com") {
    const m = u.pathname.match(
      /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{22})$/,
    );
    return m ? { provider: "spotify", kind: m[1] as "track", id: m[2] } : null;
  }
  if (host === "soundcloud.com") {
    const parts = path.slice(1).toLowerCase().split("/");
    const ok =
      (parts.length === 2 || (parts.length === 3 && parts[1] === "sets")) &&
      parts.every((p) => SC_NAME.test(p)) &&
      !["discover", "search", "you", "upload", "stream"].includes(parts[0]);
    return ok ? { provider: "soundcloud", path: parts.join("/") } : null;
  }
  if (host === "clips.twitch.tv") {
    const id = path.slice(1);
    return /^[A-Za-z0-9_-]{1,100}$/.test(id) ? { provider: "twitch", kind: "clip", id } : null;
  }
  if (host === "twitch.tv") {
    const video = path.match(/^\/videos\/(\d{1,15})$/);
    if (video) return { provider: "twitch", kind: "video", id: video[1] };
    const clip = path.match(/^\/[a-z0-9_]{1,25}\/clip\/([A-Za-z0-9_-]{1,100})$/i);
    if (clip) return { provider: "twitch", kind: "clip", id: clip[1] };
    const channel = path.match(/^\/([a-z0-9_]{3,25})$/i);
    if (channel && !["directory", "videos", "settings", "downloads"].includes(channel[1]))
      return { provider: "twitch", kind: "channel", id: channel[1].toLowerCase() };
    return null;
  }
  if (host === "tiktok.com") {
    const m = path.match(/^\/@[\w.-]{1,64}\/video\/(\d{8,25})$/);
    return m ? { provider: "tiktok", id: m[1] } : null;
  }
  return null;
}

/**
 * The iframe URL for an embed. Built from the parsed id only, never from user input. Twitch
 * requires the hostname of the page that embeds it.
 */
export function embedSrc(e: Embed, parent = "localhost") {
  switch (e.provider) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${e.id}?autoplay=1&rel=0`;
    case "spotify":
      return `https://open.spotify.com/embed/${e.kind}/${e.id}?autoplay=1`;
    case "soundcloud":
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(
        `https://soundcloud.com/${e.path}`,
      )}&auto_play=true&visual=false&show_comments=false`;
    case "twitch": {
      const p = `parent=${encodeURIComponent(parent)}`;
      if (e.kind === "clip") return `https://clips.twitch.tv/embed?clip=${e.id}&${p}&autoplay=true`;
      const what = e.kind === "video" ? `video=v${e.id}` : `channel=${e.id}`;
      return `https://player.twitch.tv/?${what}&${p}&autoplay=true`;
    }
    case "tiktok":
      return `https://www.tiktok.com/player/v1/${e.id}?autoplay=1&rel=0`;
    case "applemusic":
      return `https://embed.music.apple.com/${e.country}/${e.kind}/${e.slug}/${e.id}${
        e.song ? `?i=${e.song}` : ""
      }`;
  }
}

/** Frame size for each kind of embed, as utility classes. */
export function embedSize(e: Embed) {
  switch (e.provider) {
    case "youtube":
    case "twitch":
      return "aspect-video";
    case "spotify":
      return ["track", "episode"].includes(e.kind) ? "h-[152px]" : "h-[352px]";
    case "soundcloud":
      return e.path.includes("/sets/") ? "h-[352px]" : "h-[166px]";
    case "tiktok":
      return "mx-auto h-[575px] max-w-[325px]";
    case "applemusic":
      return e.kind === "song" || e.song ? "h-[175px]" : "h-[450px]";
  }
}

export const EMBED_LABEL: Record<Embed["provider"], string> = {
  youtube: "YouTube",
  spotify: "Spotify",
  soundcloud: "SoundCloud",
  twitch: "Twitch",
  tiktok: "TikTok",
  applemusic: "Apple Music",
};
