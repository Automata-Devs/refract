import "server-only";
import { env } from "@/lib/env";
import { fromLanyard, fromLastfm, type Presence } from "@/lib/presence";
import type { ProfileExtras } from "@/lib/validation/details";

const TTL_MS = 20_000;
const cache = new Map<string, { at: number; value: Presence }>();

async function getJson(url: string) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Refract/1.0 (profile presence)", Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
      // Workers refuse "error"; a redirect then simply counts as a failed answer.
      redirect: "manual",
    });
    return res.ok ? ((await res.json()) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Live status for a profile, fetched by our server so visitors never contact Discord, Lanyard or
 * Last.fm. Cached briefly per worker instance; a failed lookup just shows nothing.
 */
export async function getPresence(
  profileId: string,
  extras: Pick<ProfileExtras, "discordId" | "lastfm">,
): Promise<Presence> {
  const hit = cache.get(profileId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const key = env().LASTFM_API_KEY;
  const [lanyard, lastfm] = await Promise.all([
    extras.discordId
      ? getJson(`https://api.lanyard.rest/v1/users/${extras.discordId}`).then(fromLanyard)
      : null,
    extras.lastfm && key
      ? getJson(
          `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&limit=1&format=json&user=${encodeURIComponent(
            extras.lastfm,
          )}&api_key=${encodeURIComponent(key)}`,
        ).then(fromLastfm)
      : null,
  ]);
  const value: Presence = {
    discord: lanyard?.discord ?? null,
    // Prefer Last.fm when set: it covers every player, not just Spotify.
    music: lastfm ?? lanyard?.music ?? null,
  };
  if (cache.size > 5000) cache.clear();
  cache.set(profileId, { at: Date.now(), value });
  return value;
}
