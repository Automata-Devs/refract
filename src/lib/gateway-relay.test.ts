import { describe, expect, it } from "vitest";
import { gatewayUrl, relay } from "./gateway-relay";

type Listener = (event: { data?: unknown; code?: number }) => void;

function fakeSocket() {
  const listeners: Record<string, Listener> = {};
  const sent: unknown[] = [];
  const closed: number[] = [];
  return {
    sent,
    closed,
    emit: (type: string, event = {}) => listeners[type]?.(event),
    accept: () => {},
    send: (data: unknown) => void sent.push(data),
    close: (code?: number) => void closed.push(code ?? 1005),
    addEventListener: (type: string, listener: Listener) => void (listeners[type] = listener),
  };
}

const back = { url: "https://bot.example/gateway", key: "secret" };

describe("gateway relay", () => {
  it("only connects to Discord's gateway", () => {
    expect(gatewayUrl("wss://gateway-us-east1-b.discord.gg/?v=10")).toContain("discord.gg");
    for (const bad of [
      "https://gateway.discord.gg",
      "wss://evil.example/discord.gg",
      "wss://evildiscord.gg",
      "wss://discord.gg@evil.example",
      "",
    ])
      expect(() => gatewayUrl(bad)).toThrow();
  });

  it("passes messages and close codes both ways", async () => {
    const [far, near] = [fakeSocket(), fakeSocket()];
    const opened: unknown[] = [];
    await relay("wss://gateway.discord.gg/", back, async (url, headers) => {
      opened.push([url, headers]);
      return opened.length === 1 ? far : near;
    });
    expect(opened[1]).toEqual([back.url, { "X-Relay-Key": "secret" }]);
    far.emit("message", { data: "hello" });
    near.emit("message", { data: "login" });
    expect([near.sent, far.sent]).toEqual([["hello"], ["login"]]);
    far.emit("close", { code: 4004 });
    near.emit("close", { code: 1006 });
    expect([near.closed, far.closed]).toEqual([[4004], [4900]]);
  });

  it("lets go of Discord when the other side can't be reached", async () => {
    const far = fakeSocket();
    const open = async (url: string) => {
      if (url === back.url) throw new Error("down");
      return far;
    };
    await expect(relay("wss://gateway.discord.gg/", back, open)).rejects.toThrow("down");
    expect(far.closed).toEqual([4900]);
  });
});
