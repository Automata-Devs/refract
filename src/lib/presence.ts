import { z } from "zod";

/** What a profile shows live. Display data only: never the Discord ID or Last.fm username. */
export type Presence = {
  discord: { status: "online" | "idle" | "dnd" | "offline"; activity: string | null } | null;
  music: { title: string; artist: string; source: "spotify" | "lastfm"; url: string | null } | null;
};

const cut = (s: string | null | undefined, max: number) => (s ?? "").slice(0, max);

const ACTIVITY_VERB: Record<number, string> = {
  0: "Playing",
  1: "Streaming",
  3: "Watching",
  5: "Competing in",
};

/** Maps a Lanyard (lanyard.rest) response. Returns null if the user isn't monitored. */
export function fromLanyard(json: unknown): Presence | null {
  const r = z
    .object({
      success: z.literal(true),
      data: z.object({
        discord_status: z.enum(["online", "idle", "dnd", "offline"]).catch("offline"),
        activities: z
          .array(
            z.object({
              type: z.number(),
              name: z.string(),
              state: z.string().nullish(),
            }),
          )
          .catch([]),
        listening_to_spotify: z.boolean().catch(false),
        spotify: z
          .object({
            song: z.string(),
            artist: z.string(),
            track_id: z.string().nullish(),
          })
          .nullish()
          .catch(null),
      }),
    })
    .safeParse(json);
  if (!r.success) return null;
  const d = r.data.data;
  const custom = d.activities.find((a) => a.type === 4);
  const active = d.activities.find((a) => a.type in ACTIVITY_VERB);
  const activity = active
    ? `${ACTIVITY_VERB[active.type]} ${active.name}`
    : custom?.state
      ? custom.state
      : null;
  const trackId = d.spotify?.track_id;
  return {
    discord: { status: d.discord_status, activity: activity ? cut(activity, 80) : null },
    music:
      d.listening_to_spotify && d.spotify
        ? {
            title: cut(d.spotify.song, 120),
            // Lanyard separates multiple artists with semicolons.
            artist: cut(d.spotify.artist.replaceAll("; ", ", "), 120),
            source: "spotify",
            url:
              trackId && /^[A-Za-z0-9]{22}$/.test(trackId)
                ? `https://open.spotify.com/track/${trackId}`
                : null,
          }
        : null,
  };
}

/** Maps Last.fm user.getRecentTracks. Only a track marked as playing now counts. */
export function fromLastfm(json: unknown): Presence["music"] {
  const r = z
    .object({
      recenttracks: z.object({
        track: z.array(
          z.object({
            name: z.string(),
            artist: z.object({ "#text": z.string() }),
            url: z.string().nullish(),
            "@attr": z.object({ nowplaying: z.string() }).nullish(),
          }),
        ),
      }),
    })
    .safeParse(json);
  const t = r.success ? r.data.recenttracks.track[0] : undefined;
  if (!t || t["@attr"]?.nowplaying !== "true") return null;
  return {
    title: cut(t.name, 120),
    artist: cut(t.artist["#text"], 120),
    source: "lastfm",
    url: t.url && /^https:\/\/www\.last\.fm\//.test(t.url) ? t.url : null,
  };
}
