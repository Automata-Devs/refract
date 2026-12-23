/**
 * Joins a connection to Discord's gateway with one to another Worker and passes every message on,
 * unread. That Worker does its own login and heartbeats, so nothing about its bot is known here.
 * See worker/gateway-relay.ts.
 */

/** Where the other Worker accepts its side, and the key that shows it asked for this. */
export type Back = { url: string; key: string };

type Socket = Pick<WebSocket, "send" | "close"> & {
  accept(): void;
  addEventListener(
    type: string,
    listener: (event: { data?: unknown; code?: number }) => void,
  ): void;
};
type Open = (url: string, headers?: Record<string, string>) => Promise<Socket>;

/** Ends a connection without ending the bot's session, unlike 1000 and 1001. */
const LOST = 4900;

/** Only Discord's own gateway, so this can't be used to reach anything else. */
export function gatewayUrl(address: string): string {
  const url = URL.parse(address);
  if (url?.protocol !== "wss:" || !/(^|\.)discord\.gg$/.test(url.hostname))
    throw new Error("Not a Discord gateway address");
  return url.href;
}

export async function relay(discord: string, back: Back, open: Open = openSocket): Promise<void> {
  const far = await open(gatewayUrl(discord));
  let near: Socket;
  try {
    near = await open(back.url, { "X-Relay-Key": back.key });
  } catch (error) {
    far.accept();
    far.close(LOST);
    throw error;
  }
  // Messages wait until accept(), so none are missed in between.
  pass(far, near);
  pass(near, far);
  far.accept();
  near.accept();
}

function pass(from: Socket, to: Socket) {
  const close = (code = LOST) => {
    try {
      // Codes such as 1006 are only for reporting and can't be sent.
      to.close(code >= 3000 && code < 5000 ? code : LOST);
    } catch {
      // Already closed.
    }
  };
  from.addEventListener("message", ({ data }) => {
    try {
      to.send(data as string);
    } catch {
      close();
    }
  });
  from.addEventListener("close", ({ code }) => close(code));
  from.addEventListener("error", () => close());
}

async function openSocket(url: string, headers?: Record<string, string>): Promise<Socket> {
  const res = await fetch(url.replace(/^wss:/, "https:"), {
    headers: { ...headers, Upgrade: "websocket" },
  });
  const ws = (res as Response & { webSocket?: Socket | null }).webSocket;
  if (!ws) throw new Error(`No WebSocket (${res.status})`);
  return ws;
}
