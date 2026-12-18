import { describe, expect, it } from "vitest";
import { cardUrl, discordInfo, githubInfo, parseCardUrl } from "./cards";

describe("card URLs", () => {
  it("recognises repositories and invites", () => {
    expect(parseCardUrl("https://github.com/vercel/next.js")).toEqual({
      provider: "github",
      owner: "vercel",
      repo: "next.js",
    });
    expect(parseCardUrl("https://www.github.com/a-b/c.git/")).toMatchObject({ repo: "c" });
    expect(parseCardUrl("https://discord.gg/abc-123")).toEqual({
      provider: "discord",
      code: "abc-123",
    });
    expect(parseCardUrl("https://discord.com/invite/abc")).toMatchObject({ code: "abc" });
  });

  it("rejects anything else", () => {
    for (const url of [
      "http://github.com/a/b",
      "https://github.com/a",
      "https://github.com/a/b/issues",
      "https://github.com/-bad/b",
      "https://discord.com/channels/1/2",
      "https://discord.gg/a/b",
      "https://gist.github.com/a/b",
      "not a url",
    ]) {
      expect(parseCardUrl(url), url).toBeNull();
    }
  });

  it("links to a canonical URL built from the parsed parts", () => {
    expect(cardUrl({ provider: "github", owner: "a", repo: "b" })).toBe("https://github.com/a/b");
    expect(cardUrl({ provider: "discord", code: "x" })).toBe("https://discord.gg/x");
  });
});

describe("API responses", () => {
  it("reads a GitHub repository", () => {
    expect(
      githubInfo({
        full_name: "vercel/next.js",
        description: "The React Framework",
        stargazers_count: 130000,
        forks_count: 28000,
        language: "JavaScript",
        archived: false,
        private: false,
        owner: { login: "vercel" },
      }),
    ).toEqual({
      provider: "github",
      name: "vercel/next.js",
      description: "The React Framework",
      stars: 130000,
      forks: 28000,
      language: "JavaScript",
      archived: false,
    });
  });

  it("reads a Discord invite", () => {
    expect(
      discordInfo({
        code: "x",
        guild: { name: "Devs", description: null, features: ["VERIFIED"] },
        approximate_member_count: 1200,
        approximate_presence_count: 300,
      }),
    ).toEqual({
      provider: "discord",
      name: "Devs",
      description: "",
      members: 1200,
      online: 300,
      verified: true,
    });
  });

  it("caps long text and refuses unexpected shapes", () => {
    const info = githubInfo({ full_name: "a/b", description: "x".repeat(1000) });
    expect(info?.description).toHaveLength(300);
    expect(githubInfo({ message: "Not Found" })).toBeNull();
    expect(githubInfo({ full_name: "a/b", private: true })).toBeNull();
    expect(discordInfo({ code: "x" })).toBeNull();
  });
});
