import { describe, expect, it } from "vitest";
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
