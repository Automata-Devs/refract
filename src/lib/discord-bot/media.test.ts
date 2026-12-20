import { describe, expect, it } from "vitest";
import { MAX_PICTURES, namesText, picturesIn, profileParts, stillUrl } from "./media";

const signed = "https://media.discordapp.net/attachments/1/2/cat.png?ex=a&is=b&hm=c";

describe("pictures in a message", () => {
  it("asks the media proxy for a scaled JPEG still, keeping the signature", () => {
    const u = new URL(stillUrl(signed, { width: 4000, height: 2000 })!);
    expect(u.searchParams.get("hm")).toBe("c");
    expect(u.searchParams.get("format")).toBe("jpeg");
    expect([u.searchParams.get("width"), u.searchParams.get("height")]).toEqual(["768", "384"]);
    expect(stillUrl("http://insecure.example/x.png")).toBeNull();
    expect(stillUrl("not a url")).toBeNull();
  });

  it("finds uploads, videos, GIF embeds, link previews and stickers, but not files or Lottie", () => {
    const pics = picturesIn({
      attachments: [
        { url: signed, proxy_url: signed, filename: "cat.png", content_type: "image/png" },
        {
          url: "https://cdn.discordapp.com/a/clip.mp4",
          filename: "clip.mp4",
          content_type: "video/mp4",
        },
        {
          url: "https://cdn.discordapp.com/a/notes.txt",
          filename: "notes.txt",
          content_type: "text/plain",
        },
      ],
      embeds: [
        {
          type: "gifv",
          thumbnail: {
            url: "https://tenor.com/x.png",
            proxy_url: "https://images-ext-1.discordapp.net/x.png",
          },
        },
        { type: "rich" },
      ],
      sticker_items: [
        { id: "9", name: "wave", format_type: 1 },
        { id: "8", name: "lottie", format_type: 3 },
      ],
    });
    expect(pics.map((p) => p.what)).toEqual([
      "image cat.png",
      "video clip.mp4",
      "GIF",
      "sticker wave",
    ]);
    expect(pics[1].url).toContain("clip.mp4?format=jpeg");
    expect(pics[2].url).toContain("images-ext-1.discordapp.net");
  });

  it("checks at most a few pictures per message", () => {
    const attachments = Array.from({ length: 10 }, (_, i) => ({
      url: `https://cdn.discordapp.com/a/${i}.png`,
      filename: `${i}.png`,
    }));
    expect(picturesIn({ attachments })).toHaveLength(MAX_PICTURES);
  });
});

describe("profile parts", () => {
  it("reads names and every picture, keyed so a change is checked again", () => {
    const parts = profileParts(
      "1",
      { id: "2", username: "kid", global_name: "Kid", avatar: "a_abc", banner: "bbb" },
      { nick: "K", avatar: "mav", banner: null },
    );
    expect(parts.map((p) => p.field)).toEqual([
      "username",
      "display name",
      "nickname",
      "avatar",
      "banner",
      "server avatar",
    ]);
    expect(parts.find((p) => p.field === "avatar")).toMatchObject({
      url: "https://cdn.discordapp.com/avatars/2/a_abc.png?size=512",
      key: "avatar:a_abc",
    });
    expect(parts.find((p) => p.field === "server avatar")).toMatchObject({
      url: "https://cdn.discordapp.com/guilds/1/users/2/avatars/mav.png?size=512",
    });
    expect(namesText(parts)).toBe("username: kid\ndisplay name: Kid\nnickname: K");
  });

  it("skips what isn't set", () => {
    expect(profileParts("1", { id: "2", username: "plain" }).map((p) => p.field)).toEqual([
      "username",
    ]);
  });
});
