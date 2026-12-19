/**
 * Discord gateway protocol, kept free of sockets and timers so it can be tested. The Durable
 * Object in worker/discord-gateway.ts holds the connection and follows the steps this returns.
 * We ask for no events (intents 0): the connection is only there so the app shows as online.
 */

export const GATEWAY_URL = "wss://gateway.discord.gg/?v=10&encoding=json";

export const OP = {
  DISPATCH: 0,
  HEARTBEAT: 1,
  IDENTIFY: 2,
  PRESENCE_UPDATE: 3,
  RESUME: 6,
  RECONNECT: 7,
  INVALID_SESSION: 9,
  HELLO: 10,
  HEARTBEAT_ACK: 11,
} as const;

/** What survives a restart of the Durable Object, so it can resume instead of logging in again. */
export type Session = { id: string | null; resumeUrl: string | null; seq: number | null };
export const NO_SESSION: Session = { id: null, resumeUrl: null, seq: null };

export type Payload = { op: number; d?: unknown; s?: number | null; t?: string | null };

/** Shown as online, with no status line under its name. */
export const PRESENCE = { since: null, afk: false, status: "online", activities: [] };

export type Step = {
  session: Session;
  /** Payloads to send now, in order. */
  send: Payload[];
  /** Start heartbeating at this interval. */
  heartbeatMs?: number;
  /** The last heartbeat was acknowledged. */
  acked?: boolean;
  /** Close and connect again: `resume` keeps the session, `fresh` logs in again. */
  reconnect?: "resume" | "fresh";
  /** Logged in (READY) as this user, or picked the session back up (RESUMED). */
  ready?: { tag: string; appId: string } | "resumed";
};

/** Sent after every login and resume, so a status set before is cleared too. */
const presence: Payload = { op: OP.PRESENCE_UPDATE, d: PRESENCE };

const identify = (token: string): Payload => ({
  op: OP.IDENTIFY,
  d: {
    token,
    intents: 0,
    properties: { os: "linux", browser: "refract", device: "refract" },
    presence: PRESENCE,
  },
});

export const heartbeat = (session: Session): Payload => ({ op: OP.HEARTBEAT, d: session.seq });

/** The next step after a message from Discord. */
export function onPayload(session: Session, msg: Payload, token: string): Step {
  const s = typeof msg.s === "number" ? { ...session, seq: msg.s } : session;
  switch (msg.op) {
    case OP.HELLO: {
      const interval = (msg.d as { heartbeat_interval?: number })?.heartbeat_interval ?? 41_250;
      const canResume = s.id !== null && s.seq !== null;
      return {
        session: s,
        heartbeatMs: interval,
        send: [
          canResume
            ? { op: OP.RESUME, d: { token, session_id: s.id, seq: s.seq } }
            : identify(token),
        ],
      };
    }
    case OP.DISPATCH: {
      if (msg.t === "READY") {
        const d = msg.d as {
          session_id: string;
          resume_gateway_url: string;
          user: { username: string; discriminator?: string };
          application: { id: string };
        };
        const disc =
          d.user.discriminator && d.user.discriminator !== "0" ? `#${d.user.discriminator}` : "";
        return {
          session: { ...s, id: d.session_id, resumeUrl: d.resume_gateway_url },
          send: [presence],
          ready: { tag: `${d.user.username}${disc}`, appId: d.application.id },
        };
      }
      if (msg.t === "RESUMED") return { session: s, send: [presence], ready: "resumed" };
      return { session: s, send: [] };
    }
    case OP.HEARTBEAT:
      return { session: s, send: [heartbeat(s)] };
    case OP.HEARTBEAT_ACK:
      return { session: s, send: [], acked: true };
    case OP.RECONNECT:
      return { session: s, send: [], reconnect: "resume" };
    case OP.INVALID_SESSION:
      // `d` says whether the session can still be resumed.
      return msg.d === true
        ? { session: s, send: [], reconnect: "resume" }
        : { session: NO_SESSION, send: [], reconnect: "fresh" };
    default:
      return { session: s, send: [] };
  }
}

/**
 * What to do after the connection closes with this code. `stop`: Discord refuses this bot until
 * something changes (a bad token, say), so reconnecting would only burn logins.
 */
export function afterClose(code: number): "resume" | "fresh" | "stop" {
  if (
    code === 4004 ||
    code === 4010 ||
    code === 4011 ||
    code === 4012 ||
    code === 4013 ||
    code === 4014
  )
    return "stop";
  if (code === 4007 || code === 4009) return "fresh";
  return "resume";
}

/** Where to connect: the resume URL Discord gave us, or the main gateway. */
export function connectUrl(session: Session) {
  const base = session.id && session.resumeUrl ? session.resumeUrl : "wss://gateway.discord.gg";
  return `${base.replace(/\/$/, "")}/?v=10&encoding=json`;
}
