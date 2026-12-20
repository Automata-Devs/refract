import { describe, expect, it } from "vitest";
import {
  invokerId,
  notice,
  option,
  profileMessage,
  verifyDiscordRequest,
  EPHEMERAL,
  type Interaction,
} from "./discord";

const hex = (b: ArrayBuffer) => Buffer.from(b).toString("hex");

async function keyPair() {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const publicKey = hex(await crypto.subtle.exportKey("raw", pair.publicKey));
  const sign = async (timestamp: string, body: string) =>
    hex(
      await crypto.subtle.sign(
        { name: "Ed25519" },
        pair.privateKey,
        new TextEncoder().encode(timestamp + body),
      ),
    );
  return { publicKey, sign };
}

describe("verifyDiscordRequest", () => {
  const now = 1_800_000_000_000;
  const timestamp = String(now / 1000);
  const body = '{"type":1}';

  it("accepts Discord's signature and refuses anything else", async () => {
    const { publicKey, sign } = await keyPair();
    const signature = await sign(timestamp, body);
    const check = (over: Partial<Parameters<typeof verifyDiscordRequest>[0]>) =>
      verifyDiscordRequest({ publicKey, signature, timestamp, body, now, ...over });
    expect(await check({})).toBe(true);
    expect(await check({ body: '{"type":2}' })).toBe(false);
    expect(
      await check({ signature: signature.replace(/^./, (c) => (c === "0" ? "1" : "0")) }),
    ).toBe(false);
    expect(await check({ signature: null })).toBe(false);
    expect(await check({ timestamp: null })).toBe(false);
    expect(await check({ signature: "zz" })).toBe(false);
    expect(await check({ publicKey: "abcd" })).toBe(false);
    const other = await keyPair();
    expect(await check({ publicKey: other.publicKey })).toBe(false);
  });

  it("refuses an old request even when it was signed", async () => {
    const { publicKey, sign } = await keyPair();
    const old = String(now / 1000 - 10 * 60);
    const signature = await sign(old, body);
    expect(await verifyDiscordRequest({ publicKey, signature, timestamp: old, body, now })).toBe(
      false,
    );
  });
});

describe("interaction helpers", () => {
  it("reads the invoker in servers and in DMs, and string options", () => {
    const inServer: Interaction = {
      type: 2,
      member: { user: { id: "1" } },
      data: { name: "profile", options: [{ name: "username", type: 3, value: "  kai " }] },
    };
    expect(invokerId(inServer)).toBe("1");
    expect(invokerId({ type: 2, user: { id: "2" } })).toBe("2");
    expect(option(inServer, "username")).toBe("kai");
    expect(option(inServer, "user")).toBeNull();
  });

  it("builds a profile card with a button and no pings", () => {
    const msg = profileMessage({
      url: "https://refract.test/kai",
      slug: "kai",
      displayName: "Kai",
      bio: "x".repeat(500),
      avatarUrl: null,
      badges: ["Verified", "Founder"],
      links: 1200,
      views: null,
      joinedAt: new Date("2026-01-02T00:00:00Z"),
      uid: 1234,
      discordId: "123456789012345678",
    });
    const embed = msg.embeds[0];
    expect(embed.url).toBe("https://refract.test/kai");
    expect(embed.description!.length).toBeLessThanOrEqual(400);
    expect(embed.fields.map((f) => f.name)).toEqual([
      "Badges",
      "Links",
      "Joined",
      "UID",
      "Discord",
    ]);
    expect(embed.fields[1].value).toBe("1,200");
    expect(embed.fields[3].value).toBe("#1,234");
    expect(embed.fields[4].value).toBe("<@123456789012345678>");
    expect(msg.allowed_mentions.parse).toEqual([]);
    expect(msg.components[0].components[0]).toMatchObject({ style: 5, url: embed.url });
  });

  it("keeps notices private unless they're for everyone", () => {
    expect(notice("hi").flags).toBe(EPHEMERAL);
    expect("flags" in notice("hi", { everyone: true })).toBe(false);
  });
});
