import { describe, expect, it } from "vitest";
import { fromLanyard, fromLastfm } from "./presence";

const lanyard = (data: object) => ({
  success: true,
  data: {
    discord_status: "online",
    activities: [],
    listening_to_spotify: false,
    spotify: null,
    ...data,
  },
});

describe("fromLanyard", () => {
  it("reads status, a game and Spotify", () => {
    expect(
      fromLanyard(
        lanyard({
          discord_status: "dnd",
          activities: [
            { type: 4, name: "Custom Status", state: "shipping" },
            { type: 2, name: "Spotify" },
            { type: 0, name: "Minecraft" },
          ],
          listening_to_spotify: true,
          spotify: {
            song: "Midnight City",
            artist: "M83; Someone",
            track_id: "1eyzqe2QqGZUmfcPZtrIyt",
          },
        }),
      ),
    ).toEqual({
      discord: { status: "dnd", activity: "Playing Minecraft" },
      music: {
        title: "Midnight City",
        artist: "M83, Someone",
        source: "spotify",
        url: "https://open.spotify.com/track/1eyzqe2QqGZUmfcPZtrIyt",
      },
    });
  });

  it("falls back to the custom status and ignores odd track ids", () => {
    const p = fromLanyard(
      lanyard({
        activities: [{ type: 4, name: "Custom Status", state: "brb" }],
        listening_to_spotify: true,
        spotify: { song: "x", artist: "y", track_id: "javascript:alert(1)" },
      }),
    );
    expect(p?.discord?.activity).toBe("brb");
    expect(p?.music?.url).toBeNull();
  });

  it("returns null when the user isn't monitored", () => {
    expect(fromLanyard({ success: false, error: { code: "user_not_monitored" } })).toBeNull();
  });
});

describe("fromLastfm", () => {
  const track = (extra: object) => ({
    recenttracks: {
      track: [
        {
          name: "Song",
          artist: { "#text": "Band" },
          url: "https://www.last.fm/music/Band/_/Song",
          ...extra,
        },
      ],
    },
  });
  it("only shows a track playing right now", () => {
    expect(fromLastfm(track({ "@attr": { nowplaying: "true" } }))).toEqual({
      title: "Song",
      artist: "Band",
      source: "lastfm",
      url: "https://www.last.fm/music/Band/_/Song",
    });
    expect(fromLastfm(track({}))).toBeNull();
    expect(fromLastfm({ error: 6, message: "User not found" })).toBeNull();
  });
  it("drops links that aren't Last.fm pages", () => {
    expect(
      fromLastfm(track({ "@attr": { nowplaying: "true" }, url: "https://evil.test" }))?.url,
    ).toBeNull();
  });
});
