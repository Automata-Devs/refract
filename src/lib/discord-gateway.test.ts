import { describe, expect, it } from "vitest";
import {
  afterClose,
  connectUrl,
  FULL_INTENTS,
  NO_SESSION,
  OP,
  onPayload,
  type Session,
} from "./discord-gateway";

const live: Session = { id: "sess", resumeUrl: "wss://resume.discord.gg", seq: 42 };

describe("gateway protocol", () => {
  it("logs in on hello, with the asked-for events and an online status", () => {
    const step = onPayload(
      NO_SESSION,
      { op: OP.HELLO, d: { heartbeat_interval: 41250 } },
      "tok",
      FULL_INTENTS,
    );
    expect(step.heartbeatMs).toBe(41250);
    expect(step.send).toHaveLength(1);
    expect(step.send[0]).toMatchObject({
      op: OP.IDENTIFY,
      d: { token: "tok", intents: FULL_INTENTS },
    });
    expect((step.send[0].d as { presence: { status: string } }).presence.status).toBe("online");
  });

  it("resumes a saved session instead of logging in again", () => {
    const step = onPayload(live, { op: OP.HELLO, d: { heartbeat_interval: 1000 } }, "tok");
    expect(step.send[0]).toEqual({
      op: OP.RESUME,
      d: { token: "tok", session_id: "sess", seq: 42 },
    });
  });

  it("remembers the session and the bot from READY, and tracks the sequence", () => {
    const step = onPayload(
      NO_SESSION,
      {
        op: OP.DISPATCH,
        t: "READY",
        s: 1,
        d: {
          session_id: "new",
          resume_gateway_url: "wss://r.discord.gg",
          user: { id: "bot1", username: "Refract", discriminator: "3389" },
          application: { id: "app1" },
        },
      },
      "tok",
    );
    expect(step.session).toEqual({ id: "new", resumeUrl: "wss://r.discord.gg", seq: 1 });
    expect(step.ready).toEqual({ tag: "Refract#3389", appId: "app1", userId: "bot1" });
    expect(step.send).toEqual([{ op: OP.PRESENCE_UPDATE, d: expect.anything() }]);
    expect(
      onPayload(step.session, { op: OP.DISPATCH, t: "GUILD_CREATE", s: 7 }, "t").session.seq,
    ).toBe(7);
  });

  it("answers heartbeat requests and notes acknowledgements", () => {
    expect(onPayload(live, { op: OP.HEARTBEAT }, "t").send).toEqual([{ op: OP.HEARTBEAT, d: 42 }]);
    expect(onPayload(live, { op: OP.HEARTBEAT_ACK }, "t").acked).toBe(true);
  });

  it("reconnects when Discord asks, logging in again only for a dead session", () => {
    expect(onPayload(live, { op: OP.RECONNECT }, "t").reconnect).toBe("resume");
    expect(onPayload(live, { op: OP.INVALID_SESSION, d: true }, "t").reconnect).toBe("resume");
    const dead = onPayload(live, { op: OP.INVALID_SESSION, d: false }, "t");
    expect(dead.reconnect).toBe("fresh");
    expect(dead.session).toEqual(NO_SESSION);
  });

  it("passes server events on to the bot", () => {
    const step = onPayload(
      live,
      { op: OP.DISPATCH, t: "MESSAGE_CREATE", s: 43, d: { id: "m" } },
      "t",
    );
    expect(step.dispatch).toEqual({ t: "MESSAGE_CREATE", d: { id: "m" } });
    expect(step.session.seq).toBe(43);
  });

  it("stops on a bad token instead of retrying, and resumes after ordinary drops", () => {
    expect(afterClose(4004)).toBe("stop");
    expect(afterClose(4014)).toBe("limited");
    expect(afterClose(4009)).toBe("fresh");
    expect(afterClose(1006)).toBe("resume");
    expect(afterClose(4000)).toBe("resume");
  });

  it("connects to the resume URL only with a session", () => {
    expect(connectUrl(NO_SESSION)).toBe("wss://gateway.discord.gg/?v=10&encoding=json");
    expect(connectUrl(live)).toBe("wss://resume.discord.gg/?v=10&encoding=json");
  });
});
