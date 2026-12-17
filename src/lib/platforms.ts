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
    };

/** Recognises embeddable URLs. Only known providers and strictly shaped ids are accepted. */
export function parseEmbed(url: string): Embed | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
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
  return null;
}

/** The iframe URL for an embed. Built from the parsed id only, never from user input. */
export function embedSrc(e: Embed) {
  return e.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${e.id}?autoplay=1&rel=0`
    : `https://open.spotify.com/embed/${e.kind}/${e.id}?autoplay=1`;
}

export const EMBED_LABEL: Record<Embed["provider"], string> = {
  youtube: "YouTube",
  spotify: "Spotify",
};
