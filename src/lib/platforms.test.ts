import { describe, expect, it } from "vitest";
import { EMBED_FRAME_HOSTS } from "./embed-hosts";
import { embedSrc, parseEmbed, platformOf } from "./platforms";

describe("platforms", () => {
  it("recognises platforms by host, including subdomains", () => {
    expect(platformOf("https://github.com/x").name).toBe("GitHub");
    expect(platformOf("https://mira.itch.io/").name).toBe("itch.io");
    expect(platformOf("https://twitter.com/x").name).toBe("X");
    expect(platformOf("https://evilgithub.com/").name).toBe("evilgithub.com");
    expect(platformOf("mailto:a@b.c")).toEqual({ name: "Email", icon: null });
  });

  it("parses YouTube and Spotify embeds", () => {
    expect(parseEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toEqual({
      provider: "youtube",
      id: "dQw4w9WgXcQ",
    });
    expect(parseEmbed("https://youtu.be/dQw4w9WgXcQ")).toEqual({
      provider: "youtube",
      id: "dQw4w9WgXcQ",
    });
    expect(parseEmbed("https://youtube.com/shorts/dQw4w9WgXcQ")?.provider).toBe("youtube");
    expect(parseEmbed("https://open.spotify.com/intl-nl/track/4cOdK2wGLETKBW3PvgPWqT")).toEqual({
      provider: "spotify",
      kind: "track",
      id: "4cOdK2wGLETKBW3PvgPWqT",
    });
  });

  it("rejects anything else", () => {
    expect(parseEmbed("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseEmbed('https://youtube.com/watch?v=dQw4w9WgXcQ"><script>')).toBeNull();
    expect(parseEmbed("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseEmbed("https://open.spotify.com/track/../../evil")).toBeNull();
    expect(parseEmbed("https://vimeo.com/123")).toBeNull();
  });

  it("builds iframe URLs only from parsed ids", () => {
    expect(embedSrc({ provider: "youtube", id: "dQw4w9WgXcQ" })).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0",
    );
  });
});

describe("more embed providers", () => {
  it("parses SoundCloud tracks and sets", () => {
    expect(parseEmbed("https://soundcloud.com/forss/flickermood")).toEqual({
      provider: "soundcloud",
      path: "forss/flickermood",
    });
    expect(parseEmbed("https://soundcloud.com/forss/sets/soulhack/")).toEqual({
      provider: "soundcloud",
      path: "forss/sets/soulhack",
    });
    expect(parseEmbed("https://soundcloud.com/forss")).toBeNull();
    expect(parseEmbed("https://soundcloud.com/discover/sets")).toBeNull();
  });

  it("parses Twitch channels, videos and clips", () => {
    expect(parseEmbed("https://www.twitch.tv/Monstercat")).toEqual({
      provider: "twitch",
      kind: "channel",
      id: "monstercat",
    });
    expect(parseEmbed("https://www.twitch.tv/videos/1234567890")).toMatchObject({
      kind: "video",
      id: "1234567890",
    });
    expect(parseEmbed("https://clips.twitch.tv/AwkwardHelplessSalamander-x1")).toMatchObject({
      kind: "clip",
      id: "AwkwardHelplessSalamander-x1",
    });
    expect(parseEmbed("https://www.twitch.tv/xqc/clip/FunnyClip")).toMatchObject({ kind: "clip" });
    expect(parseEmbed("https://www.twitch.tv/directory")).toBeNull();
  });

  it("parses TikTok videos and Apple Music albums, songs and playlists", () => {
    expect(parseEmbed("https://www.tiktok.com/@scout2015/video/6718335390845095173")).toEqual({
      provider: "tiktok",
      id: "6718335390845095173",
    });
    expect(parseEmbed("https://www.tiktok.com/@scout2015")).toBeNull();
    expect(
      parseEmbed("https://music.apple.com/us/album/1989-taylors-version/1708308989?i=1708309016"),
    ).toEqual({
      provider: "applemusic",
      country: "us",
      kind: "album",
      slug: "1989-taylors-version",
      id: "1708308989",
      song: "1708309016",
    });
    expect(
      parseEmbed(
        "https://music.apple.com/nl/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb",
      ),
    ).toMatchObject({ kind: "playlist", id: "pl.f4d106fed2bd41149aaacabb233eb5eb" });
    expect(parseEmbed("https://music.apple.com/us/browse")).toBeNull();
  });

  it("builds iframe URLs from parsed ids only", () => {
    expect(embedSrc({ provider: "soundcloud", path: "forss/flickermood" })).toBe(
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fforss%2Fflickermood&auto_play=true&visual=false&show_comments=false",
    );
    expect(embedSrc({ provider: "twitch", kind: "channel", id: "monstercat" }, "refract.to")).toBe(
      "https://player.twitch.tv/?channel=monstercat&parent=refract.to&autoplay=true",
    );
    expect(embedSrc({ provider: "twitch", kind: "video", id: "123" }, "a.b")).toContain(
      "video=v123",
    );
    expect(embedSrc({ provider: "tiktok", id: "6718335390845095173" })).toBe(
      "https://www.tiktok.com/player/v1/6718335390845095173?autoplay=1&rel=0",
    );
    expect(
      embedSrc({
        provider: "applemusic",
        country: "us",
        kind: "album",
        slug: "x",
        id: "1",
        song: "2",
      }),
    ).toBe("https://embed.music.apple.com/us/album/x/1?i=2");
  });

  it("every iframe host is allowed by the CSP", () => {
    const samples = [
      "https://youtu.be/dQw4w9WgXcQ",
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      "https://soundcloud.com/forss/flickermood",
      "https://www.twitch.tv/monstercat",
      "https://clips.twitch.tv/Clip",
      "https://www.tiktok.com/@a/video/6718335390845095173",
      "https://music.apple.com/us/album/x/1",
    ];
    for (const url of samples) {
      const origin = new URL(embedSrc(parseEmbed(url)!)).origin;
      expect(EMBED_FRAME_HOSTS).toContain(origin);
    }
  });
});
